import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bird, BookOpen, Check, ChevronDown, ChevronUp, CircleDot, Eye, FastForward, Layers, MapPin,
  Map as MapIcon, Maximize2, Minus, Play, Plus, RefreshCw, ScrollText, Star, Turtle, X, Zap,
} from 'lucide-react';
import type { PanZoomHandle, PanZoomRect } from '../../../hub/PanZoomStage';
import { getIslandLayout } from '../engine/boards';
import {
  countMovable, getEffectiveDefend, getMaxCardPlays, getMaxEnergyPerTurn, getPlayerElements, hasReclaimOneUnlocked,
  cardCost, isSacredSite, meetsElementThreshold, pushCounts, ravageAttack, unsetAnyElements,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { ALL_POWERS, BLIGHT_CARDS } from '../engine/powers';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import type { ElementType, GameState, InnatePowerDef, InvaderCard, LandState, MovableTokenType, PlayerState } from '../engine/types';
import { handCardCommand, powerRangeLabel, powerTargetLabel, type HandCardAction } from '../powerPresentation';
import {
  cardAtTable, emptyFearDeck, growthStepLabel, landKind, presenceReach, ritualBlocker, shortLandName, tableBadges, terrorGoal,
} from '../tableRules';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopCardArt, workshopMediaUrl } from '../workshopArt';
import type { CardInspection } from './CardReader';
import { ElementIcon, TERRAIN_META } from './ElementIcon';
import { drawIsland, withOceans } from './islandCartography';
import { marksFor, PHONE_MAP_UNIT, targetsFor, type LandMark } from './IslandMap';
import { SpiritBoardDetails, trackBenefit, type BoardPage } from './SpiritBoardDetails';
import { RulesInPlay } from './RulesInPlay';
import { SpiritCardArt } from './SpiritCardArt';
import { SpiritPortrait } from './SpiritPortrait';
import { landEffects } from './LandInspector';
import { FloatingLandDrawer, invaderCardArt, invaderStepOf, phaseDisplayName, ROMAN } from './SteamFlowBar';
import { TableDialog } from './TableDialog';
import './spiritTableau.css';
import './spiritPhone.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;
type Pile = 'hand' | 'played' | 'discard';
type Sheet = 'lands' | 'land' | 'log' | 'island' | null;

export interface SpiritPhoneTableProps {
  /** The island is on a TV: this phone shows the cards, and the map only opens to pick or check a land. */
  handheld?: boolean;
  state: GameState;
  /** The seat this device controls online; null when every seat plays on this phone. */
  seatId: string | null;
  online: boolean;
  /** Online: somebody else owns the open decision. */
  waitingFor: PlayerState | null;
  menu: React.ReactNode;
  toast: React.ReactNode;
  board: (stage: React.Ref<PanZoomHandle>, onTapLand: (landId: string) => void) => React.ReactNode;
  /** Prompt and controls for any decision this screen has no dedicated layout for. */
  fallbackPrompt: React.ReactNode;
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
  onAutoInvader: () => void;
  onInnate: (playerId: string, innateId: string) => void;
  onAnyElement: (playerId: string) => void;
  onRitual: () => void;
  onCardAction: (playerId: string, cardId: string, action: HandCardAction) => void;
  onReclaimOne: (playerId: string) => void;
}

/** Height of the button row above the island (see .si-ph-stage). */
const MAP_TOOLS_PX = 48;

const shortLand = (land: LandState) => shortLandName(land.id);
const shortId = shortLandName;
const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

const FLAG_TEXT: Record<LandMark['kind'], string> = {
  inner: 'Inner land', ravage: 'Ravage', build: 'Build', blocked: 'Build blocked', defend: 'Defend', skip: 'Invaders skip',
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
  const defend = getEffectiveDefend(state, land);
  const damage = Math.max(0, attack - defend);
  return `${attack} attack${defend ? ` − ${defend} Defend` : ''}${damage >= 2 && !land.preventBlight ? ', adds Blight' : ', no Blight'}`;
}

function PhoneCard({ state, player, cardId, readOnly, onInspect, onAction }: {
  state: GameState; player: PlayerState; cardId: string; readOnly: boolean;
  onInspect: () => void; onAction: (action: HandCardAction) => void;
}) {
  const printed = ALL_POWERS[cardId];
  if (!printed) return null;
  const command = handCardCommand(state, player, printed, readOnly);
  const card = cardAtTable(state, printed);
  const art = workshopCardArt(card.name) ?? card.imageUrl;
  const speed = command.usesSlowAsFast ? 'fast' : card.speed;
  const threshold = card.threshold && (player.thresholdCards?.includes(cardId) ||
    meetsElementThreshold(getPlayerElements(player), card.threshold.elements));
  return <article className="si-ph-card" data-speed={speed} data-ready={Boolean(command.kind)}>
    <button type="button" className="si-ph-card-face" onClick={onInspect} aria-label={`Read ${card.name}`}>
      <span className="si-ph-card-art">
        {!art && card.spiritId && <SpiritCardArt id={card.spiritId} />}
        {art && <svg viewBox="161 148 496 302" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <image href={art} width="700" height="980" preserveAspectRatio="none" />
        </svg>}
        <b className="si-ph-cost">{card.cost}</b>
        <span className="si-ph-card-els">{card.elements.map((el, i) => <ElementIcon key={el + i} element={el} size={15} />)}</span>
      </span>
      <strong>{card.name}</strong>
      <span className="si-ph-card-stats">
        {speed === 'fast' ? <Bird size={12} /> : <Turtle size={12} />}{cap(speed)}
        {card.target.targetType === 'land' ? ` · R${powerRangeLabel(card.target)}` : ''}
        {threshold ? <Check size={12} className="is-met" aria-label="Threshold met" /> : null}
      </span>
      <span className="si-ph-card-target">{powerTargetLabel(card.target)}</span>
    </button>
    <button type="button" className="si-ph-card-act" disabled={!command.kind}
      onClick={() => command.kind && onAction(command.kind)}>
      {command.kind === 'play' ? 'Play' : command.kind === 'return' ? 'Take back' : command.label}
    </button>
  </article>;
}

function InnateTile({ state, player, innate, readOnly, onOpen, onUse }: {
  state: GameState; player: PlayerState; innate: InnatePowerDef; readOnly: boolean; onOpen: () => void; onUse: () => void;
}) {
  const elements = getPlayerElements(player);
  const available = getPowerAvailability(state, player, 'innate', innate.id);
  const met = innate.tiers.filter(tier => meetsElementThreshold(elements, tier.elements)).length;
  const powers = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  const speed = available.usesSlowAsFast || state.scenario === 'blitz' ? 'fast' : innate.speed;
  const canUse = !readOnly && available.canUse;
  return <article className="si-ph-card is-innate" data-speed={speed} data-ready={canUse}>
    <button type="button" className="si-ph-card-face" onClick={onOpen} aria-label={`Read innate power ${innate.name}`}>
      <small>Innate power</small>
      <strong>{innate.name}</strong>
      <span className="si-ph-card-stats">{speed === 'fast' ? <Bird size={12} /> : <Turtle size={12} />}{cap(speed)}{innate.target.targetType === 'land' ? ` · R${powerRangeLabel(innate.target)}` : ` · ${powerTargetLabel(innate.target)}`}</span>
      <span className="si-ph-tiers">
        {innate.tiers.slice(0, 4).map(tier => <span key={tier.tierIndex} data-met={meetsElementThreshold(elements, tier.elements)}>
          {Object.entries(tier.elements).map(([el, n]) => <React.Fragment key={el}>{n}<ElementIcon element={el as ElementType} size={14} /></React.Fragment>)}
        </span>)}
      </span>
    </button>
    <button type="button" className="si-ph-card-act" disabled={!canUse} onClick={onUse}>
      {canUse ? (available.isRepeat ? 'Use again' : 'Use') : powers && !readOnly && met ? available.reason ?? 'Not now' : met ? `${met} ${met === 1 ? 'level' : 'levels'} met` : 'Needs elements'}
    </button>
  </article>;
}

function InvaderSlot({ label, card, stage, now }: { label: string; card: InvaderCard | null; stage?: InvaderCard['stage']; now: boolean }) {
  const art = invaderCardArt(card, stage);
  return <span className="si-ph-inv" data-now={now}>
    {art ? <img src={workshopMediaUrl('thumbs/' + art)} alt="" /> : <i className="si-ph-inv-none" />}
    <span><small>{label}</small><b>{card ? card.label : stage ? `Stage ${ROMAN[stage]}` : 'None'}</b></span>
  </span>;
}

function PhoneSheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <TableDialog className="si-ph-sheet" label={title} onDismiss={onClose}>
    <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label={`Close ${title}`}><X size={22} /></button></header>
    <div className="si-ph-sheet-body">{children}</div>
  </TableDialog>;
}

export function SpiritPhoneTable(props: SpiritPhoneTableProps) {
  const { state, seatId, online, waitingFor, peeking, onSelectLand } = props;
  const p = state.pending;
  const viewed = state.players[state.activePlayerIndex] ?? state.players[0];
  const me = online ? state.players.find(player => player.id === seatId) ?? viewed : viewed;
  const viewedIsMine = !online || viewed.id === seatId;
  const spirit = SPIRITS[viewed.spiritId];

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
  const handheld = Boolean(props.handheld);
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

  // ------------------------------------------------------------------ the open decision
  const mine = Boolean(p) && !waitingFor;
  const targets = useMemo(() => (mine ? targetsFor(state) : null), [state, mine]);
  const legal = useMemo(() => (targets ? Object.keys(state.lands).filter(id => targets.ids.has(id)) : []), [targets, state.lands]);
  const step = p && 'movedCount' in p ? p.movedCount : p?.type === 'place_presence' ? me.energyTrackRevealed + me.playsTrackRevealed : 0;
  const decisionKey = p ? [p.type, 'powerId' in p ? p.powerId : '', 'sourceLandId' in p ? p.sourceLandId : '', step].join('|') : '';
  const legalKey = legal.join();
  const legalPick = pick && legal.includes(pick) ? pick : null;

  const landDecision = mine && !peeking && legal.length > 0;
  const mapShown = !handheld || (landDecision ? !mapHidden : mapPeek || (peeking && Boolean(p)));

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

  useEffect(() => { setPick(null); setGatherType(null); setMapHidden(false); setMapPeek(false); }, [decisionKey]);
  // Once the decision is made, step back out from the land the map had moved to.
  const decided = useRef(false);
  useEffect(() => {
    if (decided.current && !p) showWhole();
    decided.current = mine && Boolean(legalKey);
  }, [p, mine, legalKey, showWhole]);
  // A decision that needs a land brings its lands into view; later steps of it leave the map alone.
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

  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  useEffect(() => { setPile(powersPhase ? 'played' : 'hand'); setFolded(false); setFinishAsked(''); }, [powersPhase, state.phase, viewed.id]);
  useEffect(() => { setGrowth(null); }, [viewed.id, state.turn]);

  const chooseLand = (id: string) => { setPick(id); onSelectLand(id); };
  const goToLand = (id: string) => {
    chooseLand(id);
    if (mapShown) return showLands([id], 70);
    landToShow.current = id;
    if (landDecision) setMapHidden(false); else setMapPeek(true);
  };
  const toggleMap = () => {
    if (landDecision) return setMapHidden(mapShown);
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

  // ------------------------------------------------------------------ prompt
  const usable = (player: PlayerState) =>
    player.played.filter(id => getPowerAvailability(state, player, 'card', id).canUse).length +
    spiritInnates(player.spiritId).filter(innate => getPowerAvailability(state, player, 'innate', innate.id).canUse).length;
  const yours = online ? [me] : state.players;
  const usableLeft = powersPhase && !p ? yours.reduce((sum, player) => sum + usable(player), 0) : 0;
  const canStillPlay = state.phase === 'spirit_phase' && viewed.growthDone && viewed.played.length < getMaxCardPlays(viewed) &&
    viewed.hand.some(id => ALL_POWERS[id] && cardCost(state, id) <= viewed.energy);

  let title = phaseDisplayName(state);
  let text = '';
  let known = true;
  if (waitingFor) {
    title = `Waiting for ${waitingFor.name}`;
    text = `${SPIRITS[waitingFor.spiritId].name} has a decision to make.`;
  } else if (p && peeking) {
    title = 'Looking at the board';
    text = 'Your choice is still waiting.';
  } else if (p) {
    switch (p.type) {
      case 'place_presence':
        title = `Place 1 Presence${state.players.length > 1 && !online ? ` · ${me.name}` : ''}`;
        text = `${cap(presenceReach(p))}. ${p.fromDestroyed ? 'A destroyed Presence returns. Tap a glowing land.' : 'Pick a track, then tap a glowing land.'}`;
        break;
      case 'target_power':
        title = p.powerName;
        text = p.validLandIds.length ? `Tap a glowing land. ${p.targetDef.targetDescription}.` : 'No land in range. Cancel to go back.';
        break;
      case 'push_tokens':
        title = `${p.title} (${p.movedCount}/${p.maxCount})`;
        text = `From ${shortId(p.sourceLandId)}: pick a piece, then tap where it goes.`;
        break;
      case 'gather_tokens':
        title = `${p.title} (${p.movedCount}/${p.maxCount})`;
        text = `Into ${shortId(p.targetLandId)}: tap the land the piece comes from.`;
        break;
      case 'blight_cascade':
        title = `Blight cascades from ${shortId(p.sourceLandId)}`;
        text = 'Tap a neighbouring land to take 1 Blight.';
        break;
      case 'destroy_presence':
        title = 'Lose 1 Presence';
        text = `${p.reason} Tap a land with your Presence.`;
        break;
      case 'prussia_land_rush':
        title = `Land Rush on Board ${p.boardId}`;
        text = 'Tap a land without a Town. It gains 1 Town.';
        break;
      case 'choose_fear_land':
        title = `Fear: ${p.title}`;
        text = p.description;
        break;
      case 'choose_effect_land':
        title = p.title;
        text = p.description;
        break;
      default:
        title = 'title' in p ? p.title : 'Make your choice';
        text = '';
        known = !legal.length;
    }
  } else if (state.phase === 'spirit_phase') {
    const waiting = state.players.filter(player => !player.readyForNextPhase);
    if (!viewedIsMine) {
      title = `${viewed.name}'s Spirit`;
      text = viewed.readyForNextPhase ? 'Ready for Fast Powers.' : viewed.growthDone ? 'Playing cards.' : 'Choosing Growth.';
    } else if (!viewed.growthDone) {
      title = `Growth${state.players.length > 1 ? ` · ${viewed.name}` : ''}`;
      text = 'Choose how your Spirit grows this turn.';
    } else if (!viewed.readyForNextPhase) {
      title = `Play Power cards${state.players.length > 1 ? ` · ${viewed.name}` : ''}`;
      text = `${Math.max(0, getMaxCardPlays(viewed) - viewed.played.length)} of ${getMaxCardPlays(viewed)} plays and ${viewed.energy} Energy left.`;
    } else {
      title = 'Ready';
      text = `Waiting for ${waiting.map(player => player.name).join(', ')}.`;
    }
  } else if (powersPhase) {
    title = state.phase === 'fast_powers' ? 'Fast Powers' : 'Slow Powers';
    text = usableLeft ? `${usableLeft} ready to use. Tap Use on a card below.` : 'Nothing left to use this phase.';
  } else if (state.phase === 'invader_phase' && state.invaderSubPhase) {
    const invader = invaderStepOf(state, state.invaderSubPhase);
    title = `Invaders ${invader.step}/${invader.total} · ${invader.title}`;
    text = {
      blighted_island: state.isBlightedIsland ? 'The island is Blighted. Apply its effect.' : 'The island is still healthy.',
      fear: state.earnedFearCards.length ? `${state.earnedFearCards.length} Fear ${state.earnedFearCards.length === 1 ? 'card' : 'cards'} to resolve.` : 'No Fear cards earned.',
      immigration: state.immigrationCard ? 'Invaders Build once more in these lands.' : 'No card is waiting for an extra Build.',
      ravage: 'Invaders damage the land, then Dahan fight back.',
      build: 'Invaders add a Town or City to each matching land.',
      explore: 'Reveal a card. Explorers enter matching lands.',
      advance: 'The Invader cards slide one step along.',
    }[state.invaderSubPhase];
  }

  // ------------------------------------------------------------------ the big button
  const invader = state.phase === 'invader_phase' && state.invaderSubPhase ? invaderStepOf(state, state.invaderSubPhase) : null;
  type Cta = { label: React.ReactNode; run?: () => void; tone?: 'go' | 'bad'; note?: string };
  let cta: Cta | null = null;
  const pickName = legalPick ? shortId(legalPick) : '';
  const needLand: Cta = { label: 'Tap a glowing land' };
  const confirm = (label: string, tone: Cta['tone'] = 'go'): Cta =>
    legalPick ? { label, tone, run: () => props.onConfirmLand(legalPick) } : needLand;
  const askFirst = (key: string, risky: string | false, label: string, run: () => void): Cta =>
    risky && finishAsked !== key
      ? { label, tone: 'go', run: () => setFinishAsked(key) }
      : risky ? { label: 'Yes, finish', tone: 'bad', note: risky, run } : { label, tone: 'go', run };

  if (state.winner || waitingFor) cta = null;
  else if (p && peeking) cta = { label: 'Return to Choice', tone: 'go', run: props.onEndPeek };
  else if (p) {
    if (p.type === 'place_presence') cta = confirm(`Place Presence in ${pickName}`);
    else if (p.type === 'target_power') cta = legal.length ? confirm(`Use on ${pickName}`) : { label: 'No land in range' };
    else if (p.type === 'push_tokens') cta = pushNow && legal.length ? confirm(`Push ${cap(pushNow)} to ${pickName}`) : { label: 'Nothing to push' };
    else if (p.type === 'gather_tokens') cta = gatherNow
      ? { label: `Gather ${cap(gatherNow.type)} from ${pickName}`, tone: 'go', run: () => props.onGather(gatherNow.id, gatherNow.type) }
      : legal.length ? needLand : { label: 'Nothing to gather' };
    else if (p.type === 'blight_cascade') cta = confirm(`Add Blight to ${pickName}`, 'bad');
    else if (p.type === 'destroy_presence') cta = confirm(`Lose Presence in ${pickName}`, 'bad');
    else if (legal.length) cta = confirm(`Choose ${pickName}`);
  } else if (state.phase === 'spirit_phase') {
    if (!me.growthDone && viewedIsMine) {
      const option = spirit.growthOptions.find(opt => opt.id === growth);
      cta = option ? { label: `Grow: ${option.label}`, tone: 'go', run: () => props.onGrowth(viewed.id, option.id) } : { label: 'Pick a Growth option' };
    } else if (me.growthDone && me.readyForNextPhase) {
      cta = { label: online ? 'Cancel Ready' : `Cancel Ready for ${me.name}`, run: () => props.onReady(me.id) };
    } else if (me.growthDone && viewedIsMine) {
      cta = askFirst(`spirit-${me.id}-${me.played.length}`, canStillPlay && 'You can still play a card.', 'Finish Playing Cards', () => props.onReady(me.id));
    } else if (!viewedIsMine) {
      cta = { label: 'Back to your Spirit', run: () => props.onSelectPlayer(state.players.findIndex(player => player.id === me.id)) };
    }
  } else if (powersPhase) {
    cta = askFirst(`${state.phase}-${usableLeft}`, usableLeft > 0 && `${usableLeft} ${usableLeft === 1 ? 'power is' : 'powers are'} still ready.`,
      state.phase === 'fast_powers' ? 'Finish Fast Powers' : 'Finish Slow Powers', props.onFinishPowers);
  } else if (invader) {
    cta = { label: <><Play size={16} />{invader.action}</>, tone: 'go', run: props.onStepInvader };
  }

  const browsingMap = handheld && mapShown && !landDecision && !peeking;
  if (browsingMap) cta = { label: 'Back to your cards', run: toggleMap };
  else if (landDecision && !mapShown) cta = { label: <><MapIcon size={17} />Choose on the map</>, tone: 'go', run: toggleMap };

  const canReclaim = viewedIsMine && state.phase === 'spirit_phase' && !p && hasReclaimOneUnlocked(viewed) &&
    !viewed.reclaimOneUsedThisTurn && viewed.discard.length > 0;
  const growthOpen = state.phase === 'spirit_phase' && !viewed.growthDone && viewedIsMine;
  const growing = growthOpen && pile === 'hand';
  const lands = Object.values(state.lands);
  const hit = (kind: 'ravage' | 'build') => lands.filter(land =>
    marksFor(state, land).some(mark => mark.kind === kind || (kind === 'build' && mark.kind === 'blocked')));
  const stepLands = state.invaderSubPhase === 'ravage' ? hit('ravage') : state.invaderSubPhase === 'build' || state.invaderSubPhase === 'immigration' ? hit('build') : [];
  const fearEarned = Math.max(0, state.fearPoolMax - state.fearPool);
  const modalDecision = mine && !peeking && !legal.length && known && p?.type !== 'target_power' && p?.type !== 'push_tokens' && p?.type !== 'gather_tokens';
  const canFinishMove = p && (p.type === 'push_tokens' || p.type === 'gather_tokens') && !(p.required && legal.length);

  const inspectTarget = p?.type === 'target_power'
    ? () => (p.sourceKind === 'innate' ? setBoard('innate') : props.onInspect({ kind: 'power', id: p.powerId, choices: [p.powerId] }))
    : p?.type === 'choose_fear_land' ? () => props.onInspect({ kind: 'fear', id: p.fearCardId }) : null;

  const innateTiles = spiritInnates(viewed.spiritId).map(innate => <InnateTile key={innate.id} state={state} player={viewed} innate={innate}
    readOnly={!viewedIsMine} onOpen={() => setBoard('innate')} onUse={() => props.onInnate(viewed.id, innate.id)} />);
  const noRitual = powersPhase && state.scenario === 'terror' ? ritualBlocker(state) : null;
  const landChip = (id: string) => {
    const land = state.lands[id];
    return <button type="button" key={id} className="si-ph-chip" aria-pressed={legalPick === id} onClick={() => goToLand(id)}>
      <LandName land={land} /><LandTokens state={state} land={land} />
    </button>;
  };

  return <div className="si-ph" data-decision={landDecision || undefined} data-handheld={handheld || undefined} data-map={mapShown || undefined}>
    {/* Menu, island health, Fear and Terror */}
    <header className="si-ph-top">
      {props.menu}
      <button type="button" className="si-ph-status" onClick={() => setSheet('island')} aria-label="Island details: Blight, Fear, Terror and Invader cards">
        <span className="si-ph-turn"><small>Turn</small><b>{state.turn}</b></span>
        <span data-bad={state.isBlightedIsland || state.blightPool <= 2}><small>Blight left</small><b><img src={TOK.blight} alt="" />{state.blightPool}</b></span>
        <span><small>Fear</small><b><img src={TOK.fear} alt="" />{fearEarned}/{state.fearPoolMax}</b></span>
        <span data-new={state.earnedFearCards.length > 0}><small>Cards</small><b>{state.earnedFearCards.length}</b></span>
        <span><small>Terror</small><b>{ROMAN[state.terrorLevel]}</b></span>
        {tableBadges(state).filter(badge => badge.name !== 'Blitz').map(badge => <span key={badge.name}><small>{badge.name}</small><b>{badge.value}</b></span>)}
      </button>
    </header>
    <button type="button" className="si-ph-invaders" onClick={() => setSheet('island')} aria-label="Invader cards">
      {state.immigrationSlot && <InvaderSlot label="+Build" card={state.immigrationCard ?? null} now={state.invaderSubPhase === 'immigration'} />}
      <InvaderSlot label="Ravage" card={state.ravageCard} now={state.invaderSubPhase === 'ravage'} />
      <InvaderSlot label="Build" card={state.buildCard} now={state.invaderSubPhase === 'build'} />
      <InvaderSlot label="Explore" card={state.exploreCard} stage={state.invaderDeck[0]?.stage} now={state.invaderSubPhase === 'explore'} />
    </button>

    <div className="si-ph-prompt" role="status" aria-live="polite">
      {known || waitingFor || peeking ? <>
        <div><strong>{title}</strong><span>{text}</span></div>
        {inspectTarget && <button type="button" onClick={inspectTarget}><BookOpen size={16} />Card</button>}
      </> : props.fallbackPrompt}
      {handheld && !peeking && <button type="button" onClick={toggleMap}>
        {mapShown ? <Layers size={16} /> : <MapIcon size={16} />}{mapShown ? 'Cards' : 'Map'}
      </button>}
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
        <button type="button" onClick={() => { setLandFilter(legal.length ? 'legal' : 'all'); setSheet('lands'); }}><MapPin size={15} />Lands</button>
        <button type="button" onClick={() => setSheet('log')}><ScrollText size={15} />Log</button>
      </div>
      {picked && <div className="si-ph-landcard">
        <button type="button" onClick={() => { onSelectLand(picked.id); setSheet('land'); }}>
          <LandName land={picked} />
          <span className="si-ph-landcard-main">
            <small>{landKind(picked, TERRAIN_META[picked.terrain].label)}{landDecision && !legalPick ? ' · not a legal choice' : ''}</small>
            <LandTokens state={state} land={picked} />
          </span>
          <span className="si-ph-flags"><LandFlags marks={marksFor(state, picked)} />{landEffects(picked).slice(0, 1).map(effect => <em key={effect} className="si-ph-flag">{effect}</em>)}</span>
        </button>
        <button type="button" aria-label="Close land summary" onClick={() => setPick(null)}><X size={18} /></button>
      </div>}
    </main>}

    <section className="si-ph-dock" aria-label="Your actions">
      {landDecision && mapShown ? <>
        {p?.type === 'place_presence' && !p.fromDestroyed && <div className="si-ph-tracks" role="group" aria-label="Presence track">
          {(['energy', 'plays'] as const).map(track => {
            const spaces = track === 'energy' ? SPIRITS[me.spiritId].energyTrack : SPIRITS[me.spiritId].playsTrack;
            const next = spaces[track === 'energy' ? me.energyTrackRevealed : me.playsTrackRevealed];
            return <button type="button" key={track} aria-pressed={p.selectedTrack === track} disabled={!next} onClick={() => props.onTrack(track)}>
              <b>{track === 'energy' ? <Zap size={14} /> : <Layers size={14} />}{track === 'energy' ? 'Energy track' : 'Card plays track'}</b>
              <small>{next ? `Reveals ${trackBenefit(next, track)}` : 'Track is empty'}</small>
            </button>;
          })}
        </div>}
        {p?.type === 'target_power' && p.canUseShadowsReach && <div className="si-ph-tracks">
          <button type="button" aria-pressed={p.useShadowsReach} onClick={props.onShadowsReach}>
            <b><Zap size={14} />Shadows of the Dahan {p.useShadowsReach ? 'ON' : 'OFF'}</b><small>Pay 1 Energy to reach any land with Dahan</small>
          </button>
        </div>}
        {p?.type === 'push_tokens' && pushTypes.length > 0 && <div className="si-ph-tracks" role="group" aria-label="Piece to push">
          {pushable.map(({ type, count }) => <button type="button" key={type} aria-pressed={pushNow === type} onClick={() => props.onPushType(type)}>
            <b>{type in TOK && <img src={TOK[type as keyof typeof TOK]} alt="" />}{cap(type)} ×{count}</b>
          </button>)}
        </div>}
        {pickedGather.length > 1 && <div className="si-ph-tracks" role="group" aria-label="Piece to gather">
          {pickedGather.map(({ type, id }) => <button type="button" key={type} aria-pressed={gatherNow?.type === type} onClick={() => setGatherType(type)}>
            <b>{type in TOK && <img src={TOK[type as keyof typeof TOK]} alt="" />}{cap(type)} ×{countMovable(state.lands[id], type)}</b>
          </button>)}
        </div>}
        <div className="si-ph-chips" aria-label="Lands you can choose">{legal.map(landChip)}</div>
      </> : (handheld ? mapShown : modalDecision) ? null : <>
        <div className="si-ph-seats">
          {state.players.map((player, index) => {
            const active = player.id === viewed.id;
            const ready = powersPhase && !p && usable(player) > 0;
            return <button type="button" key={player.id} aria-pressed={active} style={{ '--spirit-color': player.color } as React.CSSProperties}
              aria-label={`${player.name}, ${SPIRITS[player.spiritId].name}. ${player.energy} Energy, ${player.hand.length} cards in hand.${active ? ' Open Spirit board.' : ' View.'}`}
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
        {((powersPhase && state.scenario === 'terror') || (viewedIsMine && unsetAnyElements(viewed) > 0)) && <div className="si-ph-tracks">
          {powersPhase && state.scenario === 'terror' && <button type="button" disabled={noRitual !== null} onClick={props.onRitual}>
            <b>Ritual of Terror</b><small>{noRitual ?? 'Pay 3 Energy and destroy 3 Presence.'}</small>
          </button>}
          {viewedIsMine && unsetAnyElements(viewed) > 0 && <button type="button" onClick={() => props.onAnyElement(viewed.id)}>
            <b>Choose any Element</b><small>From your Presence track, this turn.</small>
          </button>}
        </div>}
        {invader ? <div className="si-ph-forecast">
          {stepLands.length > 0 ? stepLands.map(land => <button type="button" key={land.id} className="si-ph-chip" onClick={() => goToLand(land.id)}>
            <LandName land={land} /><LandTokens state={state} land={land} />
            <small>{state.invaderSubPhase === 'ravage' ? ravageLine(state, land) : (land.disease ?? 0) > 0 ? 'Disease blocks this Build' : 'Will Build here'}</small>
          </button>) : (state.invaderSubPhase === 'ravage' || state.invaderSubPhase === 'build' || state.invaderSubPhase === 'immigration') && <p>No land is affected this step.</p>}
          <ol>{state.log.filter(entry => !entry.message.startsWith('---')).slice(0, 3).map(entry => <li key={entry.id}>{entry.message}</li>)}</ol>
        </div> : <>
          <div className="si-ph-piles" role="group" aria-label="Power cards">
            {([['hand', 'Hand', viewed.hand.length], ['played', 'Played', viewed.played.length], ['discard', 'Discard', viewed.discard.length]] as const).map(([key, label, count]) => {
              const isGrowth = key === 'hand' && growthOpen;
              return <button type="button" key={key} aria-pressed={pile === key} onClick={() => { if (pile === key) setFolded(!folded); else { setPile(key); setFolded(false); } }}>
                {isGrowth ? 'Growth' : `${label} ${count}`}{pile === key && !isGrowth && (folded ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
              </button>;
            })}
            {canReclaim
              ? <button type="button" className="is-reclaim" onClick={() => props.onReclaimOne(viewed.id)}><RefreshCw size={13} />Reclaim 1</button>
              : growthOpen && viewed.hand.length > 0 &&
                <button type="button" onClick={() => props.onInspectCard(viewed.id, viewed.hand[0])}>See hand ({viewed.hand.length})</button>}
          </div>
          {growing ? <div className="si-ph-growth">
            {spirit.growthOptions.map(option => <button type="button" key={option.id} aria-pressed={growth === option.id} onClick={() => setGrowth(option.id)}>
              <strong>{option.label}</strong>
              {option.actions.map((action, i) => <span key={i}>{
                action.type === 'reclaim_all' ? <><RefreshCw size={13} />Reclaim cards</>
                : action.type === 'gain_power' ? <><Layers size={13} />Gain a Power</>
                : action.type === 'gain_energy' ? <><img src={TOK.energy} alt="" />+{action.amount} Energy</>
                : <>{action.type === 'reclaim_one' ? <RefreshCw size={13} /> : <CircleDot size={13} />}{growthStepLabel(action)}</>
              }</span>)}
            </button>)}
          </div> : null}
          {!folded && !growing && <div className="si-ph-cards">
            {pile !== 'discard' && powersPhase && innateTiles}
            {viewed[pile].map(id => <PhoneCard key={id} state={state} player={viewed} cardId={id} readOnly={!viewedIsMine}
              onInspect={() => props.onInspectCard(viewed.id, id)} onAction={action => props.onCardAction(viewed.id, id, action)} />)}
            {pile !== 'discard' && !powersPhase && innateTiles}
            {viewed[pile].length === 0 && <p>{pile === 'hand' ? 'Hand is empty.' : pile === 'played' ? 'No cards played this turn.' : 'Discard is empty.'}</p>}
          </div>}
        </>}
      </>}

      {cta?.note && <p className="si-ph-note" role="alert">{cta.note}</p>}
      <div className="si-ph-cta">
        {p?.type === 'target_power' && mine && <button type="button" className="is-side" onClick={props.onCancelTarget}>Cancel</button>}
        {canFinishMove && mine && <button type="button" className="is-side" onClick={p.type === 'push_tokens' ? props.onFinishPush : props.onFinishGather}>Done</button>}
        {p?.type === 'choose_effect_land' && p.skipLabel && mine && <button type="button" className="is-side" onClick={props.onSkipLand}>{p.skipLabel}</button>}
        {cta?.note && <button type="button" className="is-side" onClick={() => setFinishAsked('')}>Keep going</button>}
        {cta && <button type="button" className="is-main" data-tone={cta.tone} disabled={!cta.run} onClick={cta.run}>
          {peeking && p ? <Eye size={17} /> : null}{cta.label}{cta.run && (!invader || p) && !peeking && <ArrowRight size={17} />}
        </button>}
        {invader && cta && !p && !browsingMap && <button type="button" className="is-side" onClick={props.onAutoInvader}><FastForward size={16} />Auto</button>}
      </div>
    </section>

    {board && <SpiritBoardDetails state={state} player={viewed} readOnly={!viewedIsMine} page={board} onPage={setBoard}
      onChoose={id => { setBoard(null); props.onGrowth(viewed.id, id); }} onSelectTrack={props.onTrack}
      onUseInnate={innateId => props.onInnate(viewed.id, innateId)} onClose={() => setBoard(null)} />}

    {sheet === 'lands' && <PhoneSheet title="Lands" onClose={() => setSheet(null)}>
      <div className="si-ph-piles">
        {([['all', 'All', lands.length], ['legal', 'Can choose', legal.length], ['ravage', 'Ravage', hit('ravage').length], ['build', 'Build', hit('build').length]] as const)
          .filter(([key]) => key !== 'legal' || legal.length > 0)
          .map(([key, label, count]) => <button type="button" key={key} aria-pressed={landFilter === key} onClick={() => setLandFilter(key)}>{label} {count}</button>)}
      </div>
      <div className="si-ph-landlist">
        {(landFilter === 'legal' ? legal.map(id => state.lands[id]) : landFilter === 'all' ? lands : hit(landFilter))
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
    </PhoneSheet>}

    {sheet === 'land' && state.selectedLandId && <TableDialog className="si-ph-sheet is-land" label={`Land ${shortId(state.selectedLandId)}`} onDismiss={() => setSheet(null)}>
      <FloatingLandDrawer state={state} onClose={() => setSheet(null)} />
    </TableDialog>}

    {sheet === 'log' && <PhoneSheet title="Chronicle" onClose={() => setSheet(null)}>
      <ol className="si-ph-log">{state.log.slice(0, 80).map(entry => <li key={entry.id} data-cat={entry.category}><b>T{entry.turn}</b>{entry.message}</li>)}</ol>
    </PhoneSheet>}

    {sheet === 'island' && <IslandSheet state={state} onClose={() => setSheet(null)} onInspect={props.onInspect}
      ravage={hit('ravage')} build={hit('build')} onLand={id => { setSheet(null); goToLand(id); }} />}
  </div>;
}

function SeatElements({ player }: { player: PlayerState }) {
  const elements = getPlayerElements(player);
  const shown = (Object.keys(elements) as ElementType[]).filter(el => elements[el] > 0);
  return <span className="si-ph-elements">
    {shown.length ? shown.map(el => <span key={el}><ElementIcon element={el} size={16} />{elements[el]}</span>) : <em>{SPIRITS[player.spiritId].name}</em>}
  </span>;
}

function IslandSheet({ state, onClose, onInspect, ravage, build, onLand }: {
  state: GameState; onClose: () => void; onInspect: (item: CardInspection) => void;
  ravage: LandState[]; build: LandState[]; onLand: (id: string) => void;
}) {
  const blight = state.isBlightedIsland && state.blightCardId ? BLIGHT_CARDS[state.blightCardId] : null;
  const lastFear = state.discardedFearCards[state.discardedFearCards.length - 1];
  const rows = [
    { label: 'Ravage', card: state.ravageCard, lands: ravage },
    { label: 'Build', card: state.buildCard, lands: build },
  ];
  return <PhoneSheet title="Island" onClose={onClose}>
    <section><h3><img src={TOK.blight} alt="" />{state.isBlightedIsland ? 'Blighted Island' : 'Healthy Island'}</h3>
      <p>{state.blightPool} Blight left before {state.isBlightedIsland ? 'the island is lost' : 'the card flips'}.</p>
      {blight && <><p><b>{blight.name}:</b> {blight.ongoingText}</p>
        <button type="button" onClick={() => onInspect({ kind: 'blight', id: blight.id })}>Read Blight card</button></>}
    </section>
    <section><h3><img src={TOK.fear} alt="" />Terror Level {ROMAN[state.terrorLevel]}</h3>
      <p>{terrorGoal(state)} {emptyFearDeck(state)}</p>
      <p>{state.fearPool} more Fear earns the next Fear card. {state.earnedFearCards.length} waiting, {state.fearDeck.length} left in the deck.</p>
      {lastFear && <button type="button" onClick={() => onInspect({ kind: 'fear', id: lastFear })}>Read last Fear card</button>}
    </section>
    <section><h3>Invader cards</h3>
      {rows.map(row => <div key={row.label} className="si-ph-invrow">
        <InvaderSlot label={row.label} card={row.card} now={false} />
        <span>{row.lands.map(land => <button type="button" key={land.id} onClick={() => onLand(land.id)}>{shortLand(land)}</button>)}
          {row.card && !row.lands.length && 'No land affected'}</span>
      </div>)}
      <div className="si-ph-invrow"><InvaderSlot label="Explore" card={state.exploreCard} stage={state.invaderDeck[0]?.stage} now={false} />
        <span>{state.invaderDeck.length} left. An empty deck loses the game.</span></div>
    </section>
    <RulesInPlay state={state} />
    <section><h3>Power decks</h3><p>{state.minorDeck.length} Minor and {state.majorDeck.length} Major cards left.</p></section>
    <section><h3>Spirits</h3><ul>{state.players.map(player => <li key={player.id}><b>{player.name}</b>, {SPIRITS[player.spiritId].name}: {player.energy} Energy, {player.hand.length} in hand, {player.played.length} played, {player.discard.length} discarded.{player.drowned ? ` ${player.drowned}/${state.players.length} Health drowned.` : ''}</li>)}</ul></section>
  </PhoneSheet>;
}
