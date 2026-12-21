import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Layers,
  List,
  Lock,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  ScrollText,
  Search,
  X,
} from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { SeedBadge } from '../../hub/SeedControls';
import { ActionDieView, DIE_FACE_META, EVENT_DIE_META } from './WotrCardArt';
import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, MINIONS, NATION_META, REGIONS, REGION_BY_ID } from './mapData';
import {
  getMoverTargets,
  getMovers,
  groupOf,
  moverName,
  planTargets,
  remainingMovers,
  validPlan,
  type Mover,
  type SummonId,
} from './wotrMovers';
import type {
  ActionDie,
  ActionDieFace,
  ArmyStack,
  CompanionId,
  ElvenRingId,
  MinionId,
  NationId,
  Side,
  WotrState,
} from './types';
import {
  FP_NATIONS,
  SHADOW_NATIONS,
  actionAdvancePolitics,
  actionAttack,
  actionDrawEventCard,
  actionHideFellowship,
  actionMoveArmy,
  actionMoveFellowship,
  actionMoveCharacters,
  actionMusterUnits,
  actionSeparateCompanion,
  actionSummonCharacter,
  armyHasAnyLeader,
  canMoveArmyBetween,
  canPassActionTurn,
  canPlayEventCardWithDie,
  canSummonCharacter,
  changeFellowshipGuide,
  confirmHuntAllocation,
  declareFellowship,
  discardExcessCard,
  endFellowshipPhase,
  enterMordor,
  getArmyCombatStrength,
  getArmyUnitCount,
  getEligibleGuides,
  getEventCardPlayability,
  getHuntAllocationBounds,
  getMusterTargetsForNation,
  getReachableRegionsForFellowship,
  getShadowEyesInHuntBox,
  getUnusedDice,
  otherSide,
  passActionTurn,
  resolveHuntDamageChoice,
  useElvenRing,
  type CharacterMove,
} from './wotrEngine';
import { WOTR_CUTOUT_ASSETS } from './wotrCutoutAssets';
import {
  WOTR_MAP_HEIGHT,
  WOTR_MAP_WIDTH,
  WOTR_PAINTED_BOARD_RECT,
  getWotrCartography,
} from './wotrCartography';
import { WotrMiddleEarthBoard } from './WotrMiddleEarthBoard';
import { RegionMiniaturesPopup } from './WotrMiniatures';

/* ========================================================================== */
/* Shared helpers                                                             */
/* ========================================================================== */
const SIDE_NAME: Record<Side, string> = { fp: 'Free Peoples', shadow: 'Shadow' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const placeName = (rid: string) => REGION_BY_ID[rid]?.name ?? rid;
const articled = (face: ActionDieFace) =>
  `${/^[AEIOU]/.test(DIE_FACE_META[face].label) ? 'an' : 'a'} ${DIE_FACE_META[face].label}`;

/** The token scans hold two counters side by side on a blank sheet; show just one of them. */
const Counter: React.FC<{ src: string; face?: 'left' | 'right' }> = ({ src, face = 'left' }) => (
  <i aria-hidden className={`wotr-ph-counter is-${face}`} style={{ backgroundImage: `url(${src})` }} />
);

function armySummary(army: ArmyStack): string {
  const bits = army.units
    .filter((u) => u.regular + u.elite > 0)
    .map((u) => {
      const parts = [];
      if (u.regular) parts.push(plural(u.regular, 'Regular'));
      if (u.elite) parts.push(plural(u.elite, 'Elite'));
      return `${NATION_META[u.nation].name} ${parts.join(' + ')}`;
    });
  const leaders = Object.values(army.leaders).reduce((s, c) => s + (c ?? 0), 0);
  if (leaders) bits.push(plural(leaders, 'Leader'));
  if (army.nazgul) bits.push(`${army.nazgul} Nazgûl`);
  bits.push(...army.companions.map((c) => COMPANIONS[c].name), ...army.minions.map((m) => MINIONS[m].name));
  return bits.join(', ');
}

/** Dice (by face) that could play this card right now, and why not when none can. */
export function getCardPlayOptions(
  state: WotrState,
  cardId: string,
  canAct: boolean
): { dice: ActionDie[]; reason: string | null } {
  const def = EVENT_CARD_BY_ID[cardId];
  if (!def) return { dice: [], reason: null };
  const check = getEventCardPlayability(state, cardId);
  if (!check.playable) return { dice: [], reason: check.reason ?? 'Cannot be played now' };
  if (!canAct) {
    return { dice: [], reason: `Playable on your turn with ${articled(def.eventIcon)} or Event die` };
  }
  const seen = new Set<ActionDieFace>();
  const dice = getUnusedDice(state, def.side).filter((d) => {
    if (seen.has(d.face) || !canPlayEventCardWithDie(state, d, cardId)) return false;
    seen.add(d.face);
    return true;
  });
  return {
    dice,
    reason: dice.length ? null : `Needs ${articled(def.eventIcon)} or Event die. You have none left.`,
  };
}

/** Compact hand card: name, die icon, deck. Tapping opens or selects it. */
export const PhoneCardChip: React.FC<{
  cardId: string;
  mode?: 'event' | 'combat';
  isReady?: boolean;
  isSelected?: boolean;
  onClick: () => void;
}> = ({ cardId, mode = 'event', isReady, isSelected, onClick }) => {
  const c = EVENT_CARD_BY_ID[cardId];
  if (!c) return null;
  return (
    <button
      type="button"
      className={`wotr-ph-card is-${c.side}${isReady ? ' is-ready' : ''}${isSelected ? ' is-selected' : ''}`}
      aria-label={`${mode === 'combat' ? c.combatName : c.name}${isReady ? ', playable now' : ''}`}
      onClick={onClick}
    >
      <strong>{mode === 'combat' ? c.combatName : c.name}</strong>
      <span>
        {mode === 'combat'
          ? `Initiative ${c.initiative}`
          : `${EVENT_DIE_META[c.eventIcon].glyph} ${EVENT_DIE_META[c.eventIcon].label}`}
      </span>
    </button>
  );
};

/** Combat card choice inside the battle pop-up: tap to read, then one clear button to commit. */
export const PhoneCombatPicker: React.FC<{
  state: WotrState;
  side: Side;
  onSubmit: (side: Side, cardId: string | 'none') => void;
  onInspect: (cardId: string) => void;
}> = ({ state, side, onSubmit, onInspect }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const hand = state.players[side].hand.filter((cid) => EVENT_CARD_BY_ID[cid]);
  const card = picked && hand.includes(picked) ? EVENT_CARD_BY_ID[picked] : null;
  return (
    <div className="wotr-ph-combat">
      <div className="wotr-ph-combat-ask">
        {state.players[side].name}: play a combat card?{hand.length === 0 ? ' Your hand is empty.' : ''}
      </div>
      {hand.length > 0 && (
        <div className="wotr-ph-hand">
          {hand.map((cid) => (
            <PhoneCardChip
              key={cid}
              cardId={cid}
              mode="combat"
              isSelected={cid === picked}
              onClick={() => setPicked((p) => (p === cid ? null : cid))}
            />
          ))}
        </div>
      )}
      {card && (
        <div className="wotr-ph-combat-read">
          <span>{card.combatSummary}</span>
          <button type="button" className="wotr-ph-btn" onClick={() => onInspect(card.id)}>
            Full card
          </button>
        </div>
      )}
      <div className="wotr-ph-combat-foot">
        <button type="button" className="wotr-ph-btn" onClick={() => onSubmit(side, 'none')}>
          Roll without a card
        </button>
        <button
          type="button"
          className="wotr-ph-btn is-main"
          disabled={!card}
          onClick={() => card && onSubmit(side, card.id)}
        >
          {card ? `Play ${card.combatName}` : 'Tap a card first'}
        </button>
      </div>
    </div>
  );
};

/* ========================================================================== */
/* What each army may do with the chosen die                                  */
/* ========================================================================== */
interface MarchPlan {
  move: string[];
  attack: string[];
  closed: Array<{ id: string; reason: string }>;
}

function getMarchPlans(state: WotrState, die: ActionDie | null): Record<string, MarchPlan> {
  const plans: Record<string, MarchPlan> = {};
  if (!die) return plans;
  const side = die.side;
  const canMarch =
    die.face === 'army' ||
    die.face === 'muster_army' ||
    die.face === 'will_of_the_west' ||
    (side === 'shadow' && die.face === 'muster' && state.minions.mouth_of_sauron.status === 'on_map');
  if (!canMarch && die.face !== 'character') return plans;
  for (const r of REGIONS) {
    const reg = state.regions[r.id];
    if (reg.army?.side !== side || getArmyUnitCount(reg.army) === 0) continue;
    if (!canMarch && !armyHasAnyLeader(reg.army)) continue;
    const plan: MarchPlan = { move: [], attack: [], closed: [] };
    if (reg.besiegedArmy && reg.besiegedArmy.side === otherSide(side)) plan.attack.push(r.id);
    for (const nb of r.neighbors) {
      const chk = canMoveArmyBetween(state, side, r.id, nb);
      if (chk.canAttack) plan.attack.push(nb);
      else if (chk.canMove && canMarch) plan.move.push(nb);
      else plan.closed.push({ id: nb, reason: chk.reason ?? 'Needs an Army die to march' });
    }
    if (plan.move.length || plan.attack.length) plans[r.id] = plan;
  }
  return plans;
}

type UnitType = 'regular' | 'elite' | 'leader';

const SUMMON_NEEDS: Record<SummonId, string> = {
  aragorn: 'Strider must be in Minas Tirith, Dol Amroth or Pelargir',
  gandalf_white: 'Gandalf the Grey must have left the Fellowship',
  saruman: 'Needs Isengard At War and Orthanc held',
  witch_king: 'Needs Sauron and one Free Peoples nation At War',
  mouth_of_sauron: 'Needs the Fellowship in Mordor, or every Free Peoples nation At War',
};

/* ========================================================================== */
/* Flow: one action being set up, step by step                                */
/* ========================================================================== */
type Flow =
  | { kind: 'declare' }
  | { kind: 'separate'; who: CompanionId | null }
  | { kind: 'march'; from: string | null }
  /** A Character die's plan: one die moves any or all of your characters, each once. */
  | { kind: 'mover'; who: Mover | null; plan: CharacterMove[] }
  | { kind: 'muster'; pick: { nation: NationId; unit: UnitType } | null }
  | { kind: 'politics'; nation: NationId | null }
  | { kind: 'summon'; who: SummonId }
  | { kind: 'ring'; ring: ElvenRingId | null; face: ActionDieFace | null }
  | { kind: 'confirm'; title: string; text: string; go: string; run: (s: WotrState) => WotrState };

type Sheet = 'ring' | 'war' | 'sides' | 'places' | 'log' | 'region';

interface ActionItem {
  id: string;
  label: string;
  detail?: string;
  lock?: string | null;
  tone?: 'main' | 'danger' | 'quiet';
  run: () => void;
}

export interface WotrPhoneTableProps {
  state: WotrState;
  viewerSide: Side;
  canControlSide: (side: Side) => boolean;
  isSettingUp: boolean;
  commitMove: (updater: (prev: WotrState) => WotrState) => void;
  selectedDieId: string | null;
  onSelectDie: (id: string) => void;
  selectedRegionId: string | null;
  onSelectRegion: (id: string) => void;
  fellowshipPos: { x: number; y: number; label: string };
  /** The two regions of a running battle while the player peeks at the board. */
  peekBattle: { from: string; to: string } | null;
  menu: React.ReactNode;
  waveClass: (waveId: string, style: 'slide' | 'drop' | 'deal') => string;
  onInspectCard: (cardId: string) => void;
  onInspectCharacter: (kind: 'companion' | 'minion' | 'ring_bearers', id?: CompanionId | MinionId) => void;
  onBrowseCards: () => void;
}

const MAP_MAX_SCALE = 1.9;
/** Below this zoom neighbouring regions stop being comfortable finger targets. */
const MIN_TARGET_SCALE = 0.96;

export const WotrPhoneTable: React.FC<WotrPhoneTableProps> = ({
  state,
  viewerSide,
  canControlSide,
  isSettingUp,
  commitMove,
  selectedDieId,
  onSelectDie,
  selectedRegionId,
  onSelectRegion,
  fellowshipPos,
  peekBattle,
  menu,
  waveClass,
  onInspectCard,
  onInspectCharacter,
  onBrowseCards,
}) => {
  const [flow, setFlow] = useState<Flow | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [garrison, setGarrison] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [eyes, setEyes] = useState<number | null>(null);
  const [huntPick, setHuntPick] = useState<'ring' | 'guide' | 'random_companion' | 'gollum_reveal' | null>(null);
  const [discardPick, setDiscardPick] = useState<string | null>(null);
  const [glide, setGlide] = useState<{ ids: string[]; anchor?: string; n: number } | null>(null);
  // Plan-discard guard: holds JSON of the plan whose Cancel was tapped once.
  const [discardArmedFor, setDiscardArmedFor] = useState<string | null>(null);

  const mapRef = useRef<PanZoomHandle>(null);
  const mapBoxRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const carto = useMemo(() => getWotrCartography(), []);

  const actor: Side | null =
    state.winner || state.phase === 'game_over'
      ? null
      : state.pendingHandDiscardSide
        ? state.pendingHandDiscardSide
        : state.phase === 'fellowship_phase' || state.phase === 'hunt_damage'
          ? 'fp'
          : state.phase === 'hunt_allocation'
            ? 'shadow'
            : state.phase === 'action_resolution'
              ? state.activeSide
              : null;
  const canAct = actor !== null && canControlSide(actor);
  const me: Side = canAct && actor ? actor : viewerSide;
  const opp = otherSide(me);
  const die =
    state.phase === 'action_resolution' && canAct && !state.pendingHandDiscardSide
      ? (state.dice.find((d) => d.id === selectedDieId && d.side === me && !d.used && !d.inHuntBox) ?? null)
      : null;

  const clearFlow = useCallback(() => {
    setFlow(null);
    setPicks([]);
    setNote(null);
    setDiscardArmedFor(null);
  }, []);

  // Anything half-chosen is dropped when the turn, phase or die changes under it.
  const turnKey = `${state.round}|${state.phase}|${actor}|${canAct}|${state.pendingHandDiscardSide}`;
  useEffect(() => {
    clearFlow();
    setCard(null);
    setHuntPick(null);
    setDiscardPick(null);
    setEyes(null);
  }, [turnKey, clearFlow]);
  useEffect(() => {
    clearFlow();
  }, [selectedDieId, clearFlow]);

  // Each step starts at the top of its panel.
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [flow, card, turnKey]);

  // What the other side did since this player's last action, so a quick reply is never missed.
  const lastActLogRef = useRef(0);
  const news = state.log.find((e) => e.id > lastActLogRef.current && e.side === opp) ?? null;

  const act = (updater: (s: WotrState) => WotrState) => {
    lastActLogRef.current = state.log[0]?.id ?? 0;
    clearFlow();
    setCard(null);
    commitMove(updater);
  };

  /* ---- Camera ---------------------------------------------------------- */
  const glideTo = useCallback((ids: string[], anchor?: string) => {
    if (ids.length) setGlide((g) => ({ ids, anchor, n: (g?.n ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!glide) return;
    // One frame later, so a panel that just changed height has settled.
    const raf = requestAnimationFrame(() => {
      const box = mapBoxRef.current;
      if (!box) return;
      const pts = glide.ids.map((id) => ({ id, ...carto.regionById[id].center }));
      const maxW = box.clientWidth / MIN_TARGET_SCALE;
      const maxH = box.clientHeight / MIN_TARGET_SCALE;
      const pad = 64;
      const rectOf = (list: Array<{ x: number; y: number }>): PanZoomRect => {
        const xs = list.map((p) => p.x);
        const ys = list.map((p) => p.y);
        const x = Math.min(...xs) - pad;
        const y = Math.min(...ys) - pad;
        return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y };
      };
      let rect = rectOf(glide.anchor ? [...pts, carto.regionById[glide.anchor].center] : pts);
      if (rect.width > maxW || rect.height > maxH) {
        // Too spread out to tap: show the spot that gathers the most choices; the list has them all.
        let best = glide.anchor ? carto.regionById[glide.anchor].center : pts[0];
        if (!glide.anchor) {
          let bestN = -1;
          for (const p of pts) {
            const n = pts.filter(
              (q) => Math.abs(q.x - p.x) < maxW / 2 - 40 && Math.abs(q.y - p.y) < maxH / 2 - 40
            ).length;
            if (n > bestN) {
              bestN = n;
              best = p;
            }
          }
        }
        rect = { x: best.x - maxW / 2, y: best.y - maxH / 2, width: maxW, height: maxH };
      }
      // Never closer than a comfortable reading zoom.
      const w = Math.max(rect.width, box.clientWidth / 1.35);
      const h = Math.max(rect.height, box.clientHeight / 1.35);
      mapRef.current?.focus({
        x: rect.x - (w - rect.width) / 2,
        y: rect.y - (h - rect.height) / 2,
        width: w,
        height: h,
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [glide, carto]);

  /* ---- Legal choices ---------------------------------------------------- */
  const marchPlans = useMemo(() => getMarchPlans(state, die), [state, die]);
  const movers = useMemo(() => getMovers(state, me), [state, me]);
  const politicsOptions = useMemo(() => {
    if (!die) return [];
    return (me === 'fp' ? FP_NATIONS : SHADOW_NATIONS).map((n) => {
      const p = state.politics[n];
      const ok = actionAdvancePolitics(state, die.id, n) !== state;
      const lock = ok
        ? null
        : p.step === 0
          ? 'Already At War'
          : p.step === 1 && !p.active
            ? 'Must be Active first'
            : 'Needs a Muster die';
      return { nation: n as NationId, lock };
    });
  }, [state, die, me]);
  const musterOptions = useMemo(
    () =>
      ((me === 'fp' ? FP_NATIONS : SHADOW_NATIONS) as readonly NationId[]).flatMap((n) =>
        (['regular', 'elite', 'leader'] as UnitType[])
          .filter((u) => u !== 'leader' || state.reserves[n].leader > 0)
          .map((unit) => {
            const targets = getMusterTargetsForNation(state, n).filter((rid) => {
              const s = REGION_BY_ID[rid].settlement;
              return unit !== 'elite' || s === 'stronghold' || s === 'city';
            });
            const left = state.reserves[n][unit];
            const lock =
              state.politics[n].step > 0
                ? `Not At War (step ${state.politics[n].step})`
                : left === 0
                  ? 'None left in reserve'
                  : targets.length === 0
                    ? 'No free settlement'
                    : null;
            return { nation: n, unit, left, targets, lock };
          })
      ),
    [state, me]
  );
  const unitWord = (u: UnitType, many = false) =>
    u === 'leader' ? (me === 'fp' ? (many ? 'Leaders' : 'Leader') : 'Nazgûl') : u === 'elite' ? (many ? 'Elites' : 'Elite') : many ? 'Regulars' : 'Regular';

  const { moveTargets, attackTargets } = useMemo(() => {
    const move = new Set<string>();
    const attack = new Set<string>();
    if (peekBattle) {
      move.add(peekBattle.from);
      attack.add(peekBattle.to);
    } else if (flow?.kind === 'declare') {
      for (const rid of Object.keys(getReachableRegionsForFellowship(state, state.fellowship.progress))) {
        if (rid !== state.fellowship.regionId) move.add(rid);
      }
    } else if (flow?.kind === 'separate' && flow.who) {
      const reach = getReachableRegionsForFellowship(
        state,
        state.fellowship.progress + COMPANIONS[flow.who].level
      );
      for (const rid of Object.keys(reach)) if (state.regions[rid].army?.side !== 'shadow') move.add(rid);
    } else if (flow?.kind === 'march') {
      if (!flow.from) Object.keys(marchPlans).forEach((r) => move.add(r));
      else {
        marchPlans[flow.from]?.move.forEach((r) => move.add(r));
        marchPlans[flow.from]?.attack.forEach((r) => attack.add(r));
      }
    } else if (flow?.kind === 'mover' && flow.who) {
      planTargets(state, me, flow.plan, flow.who).forEach((r) => move.add(r));
    } else if (flow?.kind === 'muster' && flow.pick) {
      const p = flow.pick;
      musterOptions.find((o) => o.nation === p.nation && o.unit === p.unit)?.targets.forEach((r) => move.add(r));
    } else if (flow?.kind === 'summon') {
      canSummonCharacter(state, flow.who).validRegionIds.forEach((r) => move.add(r));
    }
    return { moveTargets: move, attackTargets: attack };
  }, [state, flow, marchPlans, musterOptions, me, peekBattle]);
  const isPickingPlace = !peekBattle && moveTargets.size + attackTargets.size > 0;
  const legalIds = useMemo(() => [...attackTargets, ...moveTargets], [attackTargets, moveTargets]);

  const peekKey = peekBattle ? `${peekBattle.from}>${peekBattle.to}` : '';
  useEffect(() => {
    if (peekBattle) {
      setSheet(null);
      glideTo([peekBattle.from, peekBattle.to]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peekKey, glideTo]);

  const canPickTwo =
    flow?.kind === 'muster' &&
    flow.pick !== null &&
    flow.pick.unit !== 'elite' &&
    state.reserves[flow.pick.nation][flow.pick.unit] >= 2 &&
    moveTargets.size >= 2;

  const startMarch = (from: string | null) => {
    setCard(null);
    setPicks([]);
    setNote(null);
    setFlow({ kind: 'march', from });
    if (from) {
      const p = marchPlans[from];
      glideTo([...p.move, ...p.attack], from);
    } else glideTo(Object.keys(marchPlans));
  };

  /** A place tapped on the map or in a list. */
  const pickPlace = (rid: string, fromList = false) => {
    onSelectRegion(rid);
    if (peekBattle) return;
    if (!isPickingPlace) {
      if (flow) return;
      setCard(rid);
      glideTo([rid]);
      return;
    }
    setNote(null);
    if (!legalIds.includes(rid)) {
      const closed =
        flow?.kind === 'march' && flow.from ? marchPlans[flow.from]?.closed.find((c) => c.id === rid) : null;
      setNote(`${placeName(rid)}: ${closed ? closed.reason : 'not a legal choice here'}`);
      return;
    }
    if (flow?.kind === 'march' && !flow.from) {
      startMarch(rid);
      return;
    }
    if (flow?.kind === 'mover' && flow.who) {
      // The move joins the plan; the die is spent once the whole plan is confirmed.
      const { who, plan } = flow;
      startFlow({ kind: 'mover', who: null, plan: [...plan, { who: who.id, from: who.from, to: rid }] });
      return;
    }
    if (fromList) glideTo([rid], flow?.kind === 'march' && flow.from ? flow.from : undefined);
    setPicks((cur) => {
      if (cur.includes(rid)) return cur.filter((x) => x !== rid);
      if (canPickTwo) return [...cur, rid].slice(-2);
      return [rid];
    });
  };

  const startFlow = (next: Flow, ids: string[] = [], anchor?: string) => {
    setCard(null);
    setPicks([]);
    setNote(null);
    setFlow(next);
    glideTo(ids, anchor);
  };

  /* ---- Actions for the chosen die -------------------------------------- */
  const huntRisk = (() => {
    const inBox = state.fellowship.fpDiceInHuntBox;
    if (state.fellowship.mordorStep !== null) return 'In Mordor every step draws a Hunt tile.';
    const n = Math.min(5, getShadowEyesInHuntBox(state));
    return n === 0
      ? 'No Eyes in the Hunt Box: this move is safe.'
      : `The Shadow rolls ${plural(n, 'Hunt die', 'Hunt dice')}, hitting on ${Math.max(2, 6 - inBox)}+.`;
  })();

  const actions: ActionItem[] = (() => {
    if (!die) return [];
    const list: ActionItem[] = [];
    const f = die.face;
    const will = f === 'will_of_the_west';
    const isChar = f === 'character' || will;
    const isMuster = f === 'muster' || f === 'muster_army' || will;
    const fel = state.fellowship;

    if (me === 'fp') {
      if (fel.revealed && (isChar || fel.guideId === 'strider')) {
        list.push({
          id: 'hide',
          label: 'Hide the Fellowship',
          detail: 'It must be hidden to move again',
          tone: 'main',
          run: () =>
            startFlow({
              kind: 'confirm',
              title: 'Hide the Fellowship?',
              text: 'Spends this die. The Fellowship can move again afterwards.',
              go: 'Hide the Fellowship',
              run: (s) => actionHideFellowship(s, die.id),
            }),
        });
      }
      if (isChar) {
        list.push({
          id: 'fellowship',
          label: fel.mordorStep !== null ? 'Step deeper into Mordor' : 'Move the Fellowship',
          detail: huntRisk,
          lock: fel.revealed ? 'Revealed: hide it first' : null,
          tone: 'main',
          run: () =>
            startFlow(
              {
                kind: 'confirm',
                title: fel.mordorStep !== null ? 'Press on in Mordor?' : 'Move the Fellowship 1 step?',
                text: `${huntRisk} Corruption is ${fel.corruption}/12.`,
                go: 'Move the Fellowship',
                run: (s) => actionMoveFellowship(s, die.id),
              },
              [fel.regionId]
            ),
        });
      }
    }

    if (isChar || isMuster || f === 'army') {
      const n = Object.keys(marchPlans).length;
      const onlyAttack = f === 'character';
      const usable = !(f === 'muster' && n === 0 && (me === 'fp' || state.minions.mouth_of_sauron.status !== 'on_map'));
      if (usable) {
        list.push({
          id: 'march',
          label: onlyAttack ? 'Attack with a leader' : 'March or attack',
          detail: `${plural(n, 'army', 'armies')} can act`,
          lock: n === 0 ? (onlyAttack ? 'No led army next to an enemy' : 'No army can move') : null,
          tone: f === 'army' || f === 'muster_army' ? 'main' : undefined,
          run: () => startMarch(null),
        });
      }
    }

    if (isMuster) {
      const ready = musterOptions.some((o) => !o.lock);
      list.push({
        id: 'muster',
        label: 'Recruit troops',
        detail: 'In settlements of nations At War',
        lock: ready ? null : musterOptions.every((o) => state.politics[o.nation].step > 0) ? 'No nation is At War yet' : 'Nothing to recruit',
        tone: f === 'muster' ? 'main' : undefined,
        run: () => startFlow({ kind: 'muster', pick: null }),
      });
    }
    if (isMuster || politicsOptions.some((o) => !o.lock)) {
      list.push({
        id: 'politics',
        label: 'Rally a nation to war',
        detail: 'Advance the Political Track',
        lock: politicsOptions.some((o) => !o.lock) ? null : 'No nation can advance',
        run: () => startFlow({ kind: 'politics', nation: null }),
      });
    }

    if (me === 'fp' && isChar) {
      list.push({
        id: 'separate',
        label: 'Separate a companion',
        detail: 'Send one out onto the map',
        lock:
          fel.mordorStep !== null ? 'Not possible in Mordor' : fel.companions.length === 0 ? 'No companions left' : null,
        run: () => startFlow({ kind: 'separate', who: null }),
      });
    }
    if (isChar) {
      const label = me === 'fp' ? 'Move companions' : 'Move Nazgûl and minions';
      if (me === 'shadow' || movers.length > 0) {
        list.push({
          id: 'mover',
          label,
          detail: me === 'fp' ? `${movers.length} on the map; move any or all` : 'Move any or all; Nazgûl fly anywhere',
          lock: movers.length ? null : 'None on the map',
          run: () => startFlow({ kind: 'mover', who: null, plan: [] }, movers.map((m) => m.from)),
        });
      }
    }
    const summons: SummonId[] =
      me === 'fp'
        ? will
          ? ['aragorn', 'gandalf_white']
          : []
        : f === 'muster' || f === 'muster_army'
          ? ['saruman', 'witch_king', 'mouth_of_sauron']
          : [];
    for (const who of summons) {
      const rt = who in MINIONS ? state.minions[who as MinionId] : state.companions[who as CompanionId];
      if (rt.status !== 'available') continue;
      const chk = canSummonCharacter(state, who);
      const name = who in MINIONS ? MINIONS[who as MinionId].name : COMPANIONS[who as CompanionId].name;
      list.push({
        id: who,
        label: `Bring in ${name}`,
        detail: '+1 Action die each round',
        lock: chk.ok ? null : SUMMON_NEEDS[who],
        run: () => {
          startFlow({ kind: 'summon', who }, chk.validRegionIds);
          if (chk.validRegionIds.length === 1) setPicks(chk.validRegionIds);
        },
      });
    }
    if (f === 'event' || will) {
      for (const deck of ['strategy', 'character'] as const) {
        const left = state.players[me][deck === 'strategy' ? 'strategyDeck' : 'characterDeck'].length;
        const name = deck === 'strategy' ? 'Strategy' : 'Character';
        list.push({
          id: `draw-${deck}`,
          label: `Draw a ${name} card`,
          detail: `${left} left in the deck`,
          lock: left === 0 ? 'Deck is empty' : null,
          tone: f === 'event' ? 'main' : undefined,
          run: () =>
            startFlow({
              kind: 'confirm',
              title: `Draw a ${name} card?`,
              text: `Spends this die. You hold ${state.players[me].hand.length} of 6 cards${
                state.players[me].hand.length >= 6 ? ', so you will discard one' : ''
              }.`,
              go: `Draw a ${name} card`,
              run: (s) => actionDrawEventCard(s, die.id, deck),
            }),
        });
      }
    }
    const rings = state.rings.filter((r) => r.owner === me).length;
    list.push({
      id: 'ring',
      label: 'Use an Elven Ring',
      detail: `Change this die (${plural(rings, 'ring')} left)`,
      lock: rings === 0 ? 'You hold no rings' : state.ringUsedThisTurn ? 'One ring per turn' : null,
      run: () => startFlow({ kind: 'ring', ring: null, face: null }),
    });
    const mine = getUnusedDice(state, me).length;
    const theirs = getUnusedDice(state, opp).length;
    list.push({
      id: 'pass',
      label: 'Pass this turn',
      detail: 'Keep your dice for later',
      lock: canPassActionTurn(state) ? null : `Only with fewer dice (you ${mine}, they ${theirs})`,
      tone: 'quiet',
      run: () =>
        startFlow({
          kind: 'confirm',
          title: 'Pass this turn?',
          text: `You keep ${plural(mine, 'die', 'dice')}; ${state.players[opp].name} acts next.`,
          go: 'Pass',
          run: (s) => passActionTurn(s),
        }),
    });
    return [...list.filter((a) => !a.lock), ...list.filter((a) => a.lock)];
  })();

  /* ---- Pieces of the dock ---------------------------------------------- */
  const placeChips = (ids: string[], active: string[], onPick: (rid: string) => void) => (
    <div className="wotr-ph-places">
      {ids.map((rid) => {
        const army = state.regions[rid].army;
        const n = getArmyUnitCount(army);
        const isAtk = attackTargets.has(rid);
        return (
          <button
            key={rid}
            type="button"
            className={`wotr-ph-place${isAtk ? ' is-attack' : ''}${active.includes(rid) ? ' is-picked' : ''}`}
            aria-pressed={active.includes(rid)}
            onClick={() => onPick(rid)}
          >
            {active.includes(rid) && <Check size={14} />}
            <span>{placeName(rid)}</span>
            {n > 0 && army && <b className={`is-${army.side}`}>{n}</b>}
          </button>
        );
      })}
    </div>
  );

  const options = (
    list: Array<{ id: string; label: string; detail?: string; lock?: string | null; picked?: boolean; tone?: string; run: () => void }>
  ) => (
    <div className="wotr-ph-options">
      {list.map((o) => (
        <button
          key={o.id}
          type="button"
          data-action={o.id}
          disabled={Boolean(o.lock)}
          className={`wotr-ph-option${o.picked ? ' is-picked' : ''}${o.tone ? ` is-${o.tone}` : ''}`}
          onClick={o.run}
        >
          <strong>{o.label}</strong>
          {o.lock ? (
            <span className="wotr-ph-lock">
              <Lock size={11} /> {o.lock}
            </span>
          ) : (
            o.detail && <span>{o.detail}</span>
          )}
        </button>
      ))}
    </div>
  );

  let prompt = '';
  let body: React.ReactNode = null;
  let foot: { back?: { label: string; run: () => void }; go?: { label: string; ok: boolean; danger?: boolean; run: () => void } } | null =
    null;
  const back = { label: 'Back', run: clearFlow };
  const target = picks[0] ?? null;

  if (peekBattle) {
    prompt = 'Looking at the battlefield';
    body = (
      <p className="wotr-ph-text">
        {placeName(peekBattle.from)} attacks {placeName(peekBattle.to)}. Drag and pinch the map, then return to the battle.
      </p>
    );
  } else if (flow?.kind === 'confirm') {
    prompt = flow.title;
    body = <p className="wotr-ph-text">{flow.text}</p>;
    foot = { back, go: { label: flow.go, ok: true, run: () => act(flow.run) } };
  } else if (flow?.kind === 'declare') {
    prompt = target ? `Declare the Fellowship in ${placeName(target)}?` : 'Where is the Fellowship? Tap a glowing region';
    body = placeChips(legalIds, picks, (r) => pickPlace(r, true));
    foot = {
      back,
      go: { label: 'Declare here', ok: Boolean(target), run: () => act((s) => declareFellowship(s, target!)) },
    };
  } else if (flow?.kind === 'separate') {
    if (!flow.who) {
      prompt = 'Who leaves the Fellowship?';
      body = options(
        state.fellowship.companions.map((c) => ({
          id: c,
          label: COMPANIONS[c].name,
          detail: `Level ${COMPANIONS[c].level}: up to ${plural(state.fellowship.progress + COMPANIONS[c].level, 'region')}`,
          run: () => {
            const reach = getReachableRegionsForFellowship(state, state.fellowship.progress + COMPANIONS[c].level);
            startFlow(
              { kind: 'separate', who: c },
              Object.keys(reach).filter((r) => state.regions[r].army?.side !== 'shadow'),
              state.fellowship.regionId
            );
          },
        }))
      );
      foot = { back };
    } else {
      const who = flow.who;
      prompt = target ? `Send ${COMPANIONS[who].name} to ${placeName(target)}?` : `Where does ${COMPANIONS[who].name} go?`;
      body = placeChips(legalIds, picks, (r) => pickPlace(r, true));
      foot = {
        back: { label: 'Back', run: () => startFlow({ kind: 'separate', who: null }) },
        go: {
          label: `Send ${COMPANIONS[who].name}`,
          ok: Boolean(target && die),
          run: () => act((s) => actionSeparateCompanion(s, die!.id, who, target!)),
        },
      };
    }
  } else if (flow?.kind === 'march') {
    if (!flow.from) {
      prompt = die?.face === 'character' ? 'Which led army attacks?' : 'Which army acts?';
      body = placeChips(Object.keys(marchPlans), [], (r) => pickPlace(r, true));
      foot = { back };
    } else {
      const from = flow.from;
      const army = state.regions[from].army;
      const units = getArmyUnitCount(army);
      const plan = marchPlans[from];
      const isAtk = Boolean(target && attackTargets.has(target));
      const keeps = garrison && units >= 2;
      const reasons = new Map<string, string[]>();
      plan?.closed.forEach((c) => reasons.set(c.reason, [...(reasons.get(c.reason) ?? []), placeName(c.id)]));
      let odds: string | null = null;
      if (target && isAtk) {
        const siege = target === from;
        const tReg = state.regions[target];
        const def = siege ? tReg.besiegedArmy : tReg.army;
        const s = REGION_BY_ID[target].settlement;
        const fortified = siege || s === 'fortification' || (s === 'city' && tReg.control === opp);
        odds = `You roll ${plural(getArmyCombatStrength(army), 'die', 'dice')}, hitting on ${fortified ? '6' : '5+'}${
          fortified && !siege ? ' in round 1' : ''
        }. They roll ${plural(getArmyCombatStrength(def), 'die', 'dice')}, hitting on 5+.`;
      }
      prompt = target
        ? isAtk
          ? target === from
            ? `Assault the walls of ${placeName(target)}?`
            : `Attack ${placeName(target)} from ${placeName(from)}?`
          : `March to ${placeName(target)}?`
        : `${placeName(from)}: green to march, red to attack`;
      body = (
        <>
          {odds && <p className="wotr-ph-text is-danger">{odds}</p>}
          {placeChips(legalIds, picks, (r) => pickPlace(r, true))}
          {units >= 2 && (plan?.move.length ?? 0) > 0 && !isAtk && (
            <div className="wotr-ph-seg" role="group" aria-label="How many units march">
              <button type="button" className={!garrison ? 'is-on' : ''} aria-pressed={!garrison} onClick={() => setGarrison(false)}>
                March all {units}
              </button>
              <button type="button" className={garrison ? 'is-on' : ''} aria-pressed={garrison} onClick={() => setGarrison(true)}>
                Leave 1, march {units - 1}
              </button>
            </div>
          )}
          {army && <p className="wotr-ph-text">Army: {armySummary(army)}</p>}
          {[...reasons].map(([why, names]) => (
            <p key={why} className="wotr-ph-text is-quiet">
              <Lock size={11} /> {names.join(', ')}: {why}
            </p>
          ))}
        </>
      );
      foot = {
        back: { label: Object.keys(marchPlans).length > 1 ? 'Other army' : 'Back', run: () => (Object.keys(marchPlans).length > 1 ? startMarch(null) : clearFlow()) },
        go: {
          label: !target ? 'Tap a region' : isAtk ? 'Attack!' : `March ${keeps ? units - 1 : units}`,
          ok: Boolean(target && die),
          danger: isAtk,
          run: () =>
            act((s) =>
              isAtk
                ? actionAttack(s, die!.id, from, target!)
                : actionMoveArmy(s, die!.id, from, target!, keeps)
            ),
        },
      };
    }
  } else if (flow?.kind === 'mover') {
    const plan = flow.plan;
    const nameOf = (p: CharacterMove) => moverName({ id: p.who, from: p.from, count: 1 });
    if (!flow.who) {
      const left = remainingMovers(state, me, plan).map((m) => ({ m, targets: planTargets(state, me, plan, m) }));
      prompt = plan.length
        ? `${plural(plan.length, 'move')} planned. Who else moves?`
        : me === 'fp'
          ? 'Which companions move?'
          : 'Which Nazgûl and minions move?';
      body = (
        <>
          {plan.length === 0 && <p className="wotr-ph-text is-quiet">One die moves any or all of them, each once.</p>}
          {plan.length > 0 && (
            <ul className="wotr-ph-plan" aria-label="Planned moves">
              {plan.map((p, i) => {
                // Companions leaving together travel as far as the best of them, so the group is shown.
                const group = me === 'fp' ? groupOf(plan.slice(0, i), p) : [];
                return (
                  <li key={`${p.who}-${p.from}-${p.to}-${i}`}>
                    <span>
                      <strong>{nameOf(p)}</strong> {placeName(p.from)} → {placeName(p.to)}
                      {group.length > 0 && <em> with {group.map(nameOf).join(' and ')}</em>}
                    </span>
                    <button
                      type="button"
                      className="wotr-ph-plan-x"
                      aria-label={`Take back ${nameOf(p)}'s move to ${placeName(p.to)}`}
                      onClick={() =>
                        // A companion who only reached its place with this one drops out too.
                        startFlow({ kind: 'mover', who: null, plan: validPlan(state, me, plan.filter((_, j) => j !== i)) })
                      }
                    >
                      <X size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {left.length > 0 ? (
            options(
              left.map(({ m, targets }) => ({
                id: `${m.id}-${m.from}`,
                label: `${moverName(m)}${m.count > 1 ? ` (1 of ${m.count})` : ''}`,
                detail: `In ${placeName(m.from)}`,
                lock: targets.length ? null : 'No legal move',
                run: () => startFlow({ kind: 'mover', who: m, plan }, targets, m.from),
              }))
            )
          ) : (
            <p className="wotr-ph-text is-quiet">Everyone who can move has a place.</p>
          )}
        </>
      );
      const planKey = JSON.stringify(plan);
      const discardArmed = plan.length > 0 && discardArmedFor === planKey;
      foot = {
        back: plan.length
          ? discardArmed
            ? { label: `Discard ${plural(plan.length, 'move')}?`, run: clearFlow }
            : { label: 'Cancel', run: () => setDiscardArmedFor(planKey) }
          : { label: 'Back', run: clearFlow },
        go: plan.length
          ? {
              label: `Move ${plural(plan.length, 'character')}`,
              ok: Boolean(die),
              run: () => act((s) => actionMoveCharacters(s, die!.id, plan)),
            }
          : undefined,
      };
    } else {
      const who = flow.who;
      prompt = `Where does ${moverName(who)} go?`;
      // Places only reachable by joining a faster companion already heading there from the same region.
      const own = new Set(getMoverTargets(state, me, who));
      const joins = legalIds.filter((r) => !own.has(r));
      body = (
        <>
          {placeChips(legalIds, [], (r) => pickPlace(r, true))}
          {joins.map((r) => (
            <p key={r} className="wotr-ph-text is-quiet">
              {placeName(r)}: travels with{' '}
              {plan
                .filter((p) => p.from === who.from && p.to === r)
                .map(nameOf)
                .join(' and ')}
            </p>
          ))}
        </>
      );
      foot = { back: { label: 'Back', run: () => startFlow({ kind: 'mover', who: null, plan }) } };
    }
  } else if (flow?.kind === 'muster') {
    if (!flow.pick) {
      prompt = 'What do you recruit?';
      const sorted = [...musterOptions.filter((o) => !o.lock), ...musterOptions.filter((o) => o.lock)];
      body = options(
        sorted.map((o) => ({
          id: `${o.nation}-${o.unit}`,
          label: `${NATION_META[o.nation].name} ${unitWord(o.unit, o.unit !== 'elite')}`,
          detail: `${o.left} in reserve${o.unit !== 'elite' && o.left > 1 && o.targets.length > 1 ? ', recruit up to 2' : ''}`,
          lock: o.lock,
          run: () => startFlow({ kind: 'muster', pick: { nation: o.nation, unit: o.unit } }, o.targets),
        }))
      );
      foot = { back };
    } else {
      const { nation, unit } = flow.pick;
      prompt = picks.length
        ? `${NATION_META[nation].name} ${unitWord(unit)} in ${picks.map(placeName).join(' and ')}?`
        : canPickTwo
          ? 'Tap 1 or 2 settlements'
          : 'Tap a settlement';
      body = (
        <>
          {placeChips(legalIds, picks, (r) => pickPlace(r, true))}
          {canPickTwo && <p className="wotr-ph-text is-quiet">One unit in each of up to two different settlements.</p>}
        </>
      );
      foot = {
        back: { label: 'Back', run: () => startFlow({ kind: 'muster', pick: null }) },
        go: {
          label: picks.length ? `Recruit ${picks.length}` : 'Recruit',
          ok: Boolean(picks.length && die),
          run: () => act((s) => actionMusterUnits(s, die!.id, nation, picks[0], unit, picks[1])),
        },
      };
    }
  } else if (flow?.kind === 'politics') {
    const p = flow.nation ? state.politics[flow.nation] : null;
    prompt = flow.nation && p
      ? `${NATION_META[flow.nation].name}: ${p.step === 1 ? 'go to war?' : `step ${p.step} to ${p.step - 1}?`}`
      : 'Which nation advances toward war?';
    body = options(
      politicsOptions.map((o) => {
        const pol = state.politics[o.nation];
        return {
          id: o.nation,
          label: NATION_META[o.nation].name,
          detail: pol.step === 1 ? 'Step 1, then At War' : `Step ${pol.step}, then ${pol.step - 1}`,
          lock: o.lock,
          picked: flow.nation === o.nation,
          run: () => setFlow({ kind: 'politics', nation: o.nation }),
        };
      })
    );
    foot = {
      back,
      go: {
        label: 'Advance',
        ok: Boolean(flow.nation && die),
        run: () => act((s) => actionAdvancePolitics(s, die!.id, flow.nation!)),
      },
    };
  } else if (flow?.kind === 'summon') {
    const who = flow.who;
    const name = who in MINIONS ? MINIONS[who as MinionId].name : COMPANIONS[who as CompanionId].name;
    prompt = target ? `Bring ${name} into ${placeName(target)}?` : `Where does ${name} arrive?`;
    body = placeChips(legalIds, picks, (r) => pickPlace(r, true));
    foot = {
      back,
      go: {
        label: `Bring in ${name}`,
        ok: Boolean(target && die),
        run: () => act((s) => actionSummonCharacter(s, die!.id, who, target!)),
      },
    };
  } else if (flow?.kind === 'ring' && die) {
    const faces = (['character', 'army', 'muster', 'event', 'muster_army', 'eye'] as ActionDieFace[]).filter(
      (f) => f !== die.face && (f !== 'eye' || me === 'shadow')
    );
    const mine = state.rings.filter((r) => r.owner === me);
    const ring = flow.ring ?? mine[0]?.id ?? null;
    prompt = flow.face
      ? `Change the ${DIE_FACE_META[die.face].label} die to ${DIE_FACE_META[flow.face].label}?`
      : `Change the ${DIE_FACE_META[die.face].label} die to what?`;
    body = (
      <>
        <div className="wotr-ph-places">
          {mine.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`wotr-ph-place${ring === r.id ? ' is-picked' : ''}`}
              aria-pressed={ring === r.id}
              onClick={() => setFlow({ ...flow, ring: r.id })}
            >
              <Counter src={`/assets/wotr/tokens/ring_${r.id}.webp`} face={me === 'fp' ? 'left' : 'right'} />
              <span>{r.name}</span>
            </button>
          ))}
        </div>
        {options(
          faces.map((f) => ({
            id: f,
            label: DIE_FACE_META[f].label,
            detail: f === 'eye' ? 'Goes to the Hunt Box' : undefined,
            picked: flow.face === f,
            run: () => setFlow({ ...flow, ring, face: f }),
          }))
        )}
        <p className="wotr-ph-text is-quiet">
          {me === 'fp' ? 'The ring then passes to the Shadow.' : 'The ring is then removed from the game.'}
        </p>
      </>
    );
    foot = {
      back,
      go: {
        label: 'Use the ring',
        ok: Boolean(flow.face && ring),
        // Keep the die selected; only its face changes.
        run: () => act((s) => useElvenRing(s, ring!, die.id, flow.face!)),
      },
    };
  } else if (card && !state.pendingHandDiscardSide) {
    const def = REGION_BY_ID[card];
    const reg = state.regions[card];
    const pol = def.nation ? state.politics[def.nation] : null;
    prompt = `${def.name}${def.settlement ? ` · ${def.settlement[0].toUpperCase()}${def.settlement.slice(1)}` : ''}${def.vp ? ` · ${def.vp} VP` : ''}`;
    body = (
      <>
        <p className="wotr-ph-text">
          {def.nation ? `${NATION_META[def.nation].name} ${pol?.step === 0 ? '(At War)' : `(step ${pol?.step}, ${pol?.active ? 'active' : 'passive'})`}` : 'Neutral land'}
          {reg.control ? ` · held by the ${SIDE_NAME[reg.control]}` : ''}
        </p>
        {reg.army && getArmyUnitCount(reg.army) > 0 ? (
          <p className={`wotr-ph-text is-${reg.army.side}`}>
            <b>{SIDE_NAME[reg.army.side]} army:</b> {armySummary(reg.army)}
          </p>
        ) : (
          <p className="wotr-ph-text is-quiet">No field army here.</p>
        )}
        {reg.besiegedArmy && getArmyUnitCount(reg.besiegedArmy) > 0 && (
          <p className={`wotr-ph-text is-${reg.besiegedArmy.side}`}>
            <b>Besieged inside:</b> {armySummary(reg.besiegedArmy)}
          </p>
        )}
        {(reg.freeCompanions.length > 0 || reg.loneNazgul > 0 || reg.loneMinions.length > 0) && (
          <p className="wotr-ph-text">
            On their own:{' '}
            {[
              ...reg.freeCompanions.map((c) => COMPANIONS[c].name),
              ...(reg.loneNazgul ? [`${reg.loneNazgul} Nazgûl`] : []),
              ...reg.loneMinions.map((m) => MINIONS[m].name),
            ].join(', ')}
          </p>
        )}
        {state.fellowship.regionId === card && state.fellowship.mordorStep === null && (
          <p className="wotr-ph-text">Last known place of the Fellowship (+{state.fellowship.progress}).</p>
        )}
        <div className="wotr-ph-inline">
          <button type="button" className="wotr-ph-btn" onClick={() => setSheet('region')}>
            Full details
          </button>
          {marchPlans[card] && (
            <button type="button" className="wotr-ph-btn is-main" onClick={() => startMarch(card)}>
              {marchPlans[card].move.length === 0 ? 'Attack from here' : 'March from here'}
            </button>
          )}
        </div>
      </>
    );
    foot = { back: { label: 'Close', run: () => setCard(null) } };
  } else if (isSettingUp) {
    prompt = 'Setting up Middle-earth…';
  } else if (!canAct) {
    prompt =
      state.winner !== null
        ? `${SIDE_NAME[state.winner]} victory`
        : actor
          ? `Waiting for ${state.players[actor].name}`
          : 'Battle under way';
    body = (
      <div className="wotr-ph-news">
        {state.log.slice(0, 6).map((e) => (
          <p key={e.id} className={`wotr-ph-text is-${e.side}`}>
            {e.text}
          </p>
        ))}
      </div>
    );
  } else if (state.pendingHandDiscardSide) {
    const hand = state.players[state.pendingHandDiscardSide].hand.filter((c) => EVENT_CARD_BY_ID[c]);
    const side = state.pendingHandDiscardSide;
    const c = discardPick && hand.includes(discardPick) ? EVENT_CARD_BY_ID[discardPick] : null;
    prompt = c ? `Discard ${c.name}?` : `Hand limit is 6: discard ${hand.length - 6}`;
    body = (
      <>
        {c && (
          <p className="wotr-ph-text">
            <b>Event:</b> {c.eventSummary} <b>Combat:</b> {c.combatSummary}
          </p>
        )}
        <div className="wotr-ph-grid">
          {hand.map((cid) => (
            <PhoneCardChip key={cid} cardId={cid} isSelected={cid === discardPick} onClick={() => setDiscardPick(cid)} />
          ))}
        </div>
      </>
    );
    foot = {
      back: c ? { label: 'See full card', run: () => onInspectCard(c.id) } : undefined,
      go: { label: c ? 'Discard it' : 'Tap a card', ok: Boolean(c), danger: true, run: () => act((s) => discardExcessCard(s, side, c!.id)) },
    };
  } else if (state.phase === 'fellowship_phase') {
    const fel = state.fellowship;
    const reach = getReachableRegionsForFellowship(state, fel.progress);
    const guides = getEligibleGuides(state);
    const free = !fel.revealed && fel.mordorStep === null;
    const canMordor = free && (reach.minas_morgul !== undefined || reach.morannon !== undefined);
    prompt = 'Fellowship phase: declare, or roll the dice';
    body = (
      <>
        {options([
          ...(canMordor
            ? [
                {
                  id: 'mordor',
                  label: 'Enter Mordor',
                  detail: 'Begin the last 5 steps to Mount Doom',
                  tone: 'main',
                  run: () =>
                    startFlow({
                      kind: 'confirm' as const,
                      title: 'Enter Mordor?',
                      text: 'The Fellowship leaves the map. Every step from here draws a Hunt tile.',
                      go: 'Enter Mordor',
                      run: (s: WotrState) => enterMordor(s),
                    }),
                },
              ]
            : []),
          {
            id: 'declare',
            label: 'Declare position',
            detail: `Up to ${plural(fel.progress, 'region')} from ${placeName(fel.regionId)}`,
            lock: fel.mordorStep !== null ? 'Already in Mordor' : fel.revealed ? 'Already revealed' : fel.progress === 0 ? 'It has not moved yet' : null,
            run: () =>
              startFlow(
                { kind: 'declare' },
                Object.keys(reach).filter((r) => r !== fel.regionId),
                fel.regionId
              ),
          },
          ...(guides.length > 1
            ? guides.map((g) => ({
                id: `guide-${g}`,
                label: `Guide: ${COMPANIONS[g].name}`,
                detail: fel.guideId === g ? 'Leading now' : 'Tap to make Guide',
                picked: fel.guideId === g,
                run: () => {
                  if (fel.guideId !== g) commitMove((s) => changeFellowshipGuide(s, g));
                },
              }))
            : []),
        ])}
        <p className="wotr-ph-text is-quiet">
          {placeName(fel.regionId)}, +{fel.progress}. Guide: {COMPANIONS[fel.guideId].name}. Corruption {fel.corruption}/12.
        </p>
      </>
    );
    foot = { go: { label: 'Done: on to the Hunt', ok: true, run: () => act((s) => endFellowshipPhase(s)) } };
  } else if (state.phase === 'hunt_allocation') {
    const { min, max } = getHuntAllocationBounds(state);
    const n = Math.max(min, Math.min(max, eyes ?? Math.max(min, 1)));
    prompt = 'How many dice hunt the Ring?';
    body = (
      <>
        <div className="wotr-ph-eyes" role="group" aria-label="Dice for the Hunt Box">
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((v) => (
            <button key={v} type="button" className={v === n ? 'is-on' : ''} aria-pressed={v === n} onClick={() => setEyes(v)}>
              {v}
            </button>
          ))}
        </div>
        <p className="wotr-ph-text">
          Choose {min} to {max}. Each one is an Eye in the Hunt Box; the rest are rolled as Action dice.
        </p>
      </>
    );
    foot = { go: { label: `Place ${n} and roll the dice`, ok: true, run: () => act((s) => confirmHuntAllocation(s, n)) } };
  } else if (state.phase === 'hunt_damage' && state.pendingHunt) {
    const ph = state.pendingHunt;
    const fel = state.fellowship;
    const guide = COMPANIONS[fel.guideId];
    prompt = `The Eye finds you: ${ph.remainingDamage} Hunt damage`;
    const list = [
      {
        id: 'ring',
        label: `Take ${ph.remainingDamage} Corruption`,
        detail: `${fel.corruption} to ${fel.corruption + ph.remainingDamage} of 12${fel.corruption + ph.remainingDamage >= 12 ? ': you would lose!' : ''}`,
      },
      ...(fel.guideId !== 'gollum' && fel.companions.includes(fel.guideId)
        ? [{ id: 'guide', label: `Sacrifice ${guide.name}`, detail: `The Guide absorbs ${guide.level}` }]
        : []),
      ...(fel.companions.length > 0
        ? [{ id: 'random_companion', label: 'Lose a random companion', detail: `Absorbs their level (${fel.companions.length} in the Fellowship)` }]
        : []),
      ...(fel.guideId === 'gollum' && !ph.willReveal && !fel.revealed && fel.mordorStep === null
        ? [{ id: 'gollum_reveal', label: 'Gollum reveals you', detail: 'Reduces the damage by 1' }]
        : []),
    ] as Array<{ id: NonNullable<typeof huntPick>; label: string; detail: string }>;
    body = (
      <>
        <p className="wotr-ph-text">
          Hunt tile: <b>{ph.tile.label}</b>
          {ph.willReveal ? ' · the Fellowship will be revealed' : ''}
          {ph.willStop ? ' · it does not advance' : ''}
        </p>
        {options(list.map((o) => ({ ...o, picked: huntPick === o.id, run: () => setHuntPick(o.id) })))}
      </>
    );
    foot = {
      go: {
        label: huntPick ? (list.find((o) => o.id === huntPick)?.label ?? 'Confirm') : 'Choose how to bear it',
        ok: Boolean(huntPick),
        danger: true,
        run: () => {
          const choice = huntPick!;
          setHuntPick(null);
          act((s) => resolveHuntDamageChoice(s, choice));
        },
      },
    };
  } else if (state.phase === 'action_resolution') {
    prompt = die ? `${DIE_FACE_META[die.face].label} die: choose an action` : 'Tap one of your dice';
    body = options(actions);
  }

  const myDice = state.dice.filter((d) => d.side === me && !d.inHuntBox && !d.used);
  const hand = state.players[me].hand.filter((cid) => EVENT_CARD_BY_ID[cid]);
  const oppHand = state.players[opp].hand.length;
  const oppDice = getUnusedDice(state, opp).length;
  const fel = state.fellowship;
  const isMyAction = canAct && state.phase === 'action_resolution' && !state.pendingHandDiscardSide;

  return (
    <div className="wotr-ph">
      {/* Status strip */}
      <header className="wotr-ph-status">
        <button
          type="button"
          className={`wotr-ph-stat${fel.corruption >= 8 || fel.revealed ? ' is-alert' : ''}`}
          aria-label={`Fellowship ${fel.mordorStep !== null ? `Mordor step ${fel.mordorStep} of 5` : `progress ${fel.progress}`}, corruption ${fel.corruption} of 12, open details`}
          onClick={() => setSheet('ring')}
        >
          <span>{fel.mordorStep !== null ? 'Mordor' : fel.revealed ? 'Revealed' : 'Fellowship'}</span>
          <strong className={waveClass('tracks', 'drop')}>
            <Counter src={WOTR_CUTOUT_ASSETS.tokens.fellowship} />
            {fel.mordorStep !== null ? `${fel.mordorStep}/5` : `+${fel.progress}`}
            <Counter src={WOTR_CUTOUT_ASSETS.tokens.corruption} />
            {fel.corruption}/12
          </strong>
        </button>
        <button
          type="button"
          className="wotr-ph-stat"
          aria-label={`Victory points: Free Peoples ${state.fpMilitaryVp} of 4, Shadow ${state.shadowMilitaryVp} of 10, open details`}
          onClick={() => setSheet('war')}
        >
          <span>Victory</span>
          <strong>
            <img src={WOTR_CUTOUT_ASSETS.crests.fp} alt="" />
            {state.fpMilitaryVp}/4
            <img src={WOTR_CUTOUT_ASSETS.crests.shadow} alt="" />
            {state.shadowMilitaryVp}/10
          </strong>
        </button>
        <button
          type="button"
          className="wotr-ph-stat"
          aria-label={`${getShadowEyesInHuntBox(state)} Eyes in the Hunt Box, open details`}
          onClick={() => setSheet('ring')}
        >
          <span>Hunt</span>
          <strong>
            <img src={WOTR_CUTOUT_ASSETS.units.huntTileEye} alt="" />
            {getShadowEyesInHuntBox(state)}
          </strong>
        </button>
        <button
          type="button"
          className={`wotr-ph-stat is-${opp}`}
          aria-label={`${state.players[opp].name}: ${plural(oppHand, 'card')} in hand, ${plural(oppDice, 'die', 'dice')} left, open details`}
          onClick={() => setSheet('sides')}
        >
          <span>{opp === 'fp' ? 'Free P.' : 'Shadow'}</span>
          <strong>
            <Layers size={13} />
            {oppHand}
            <i className="wotr-ph-pip" />
            {oppDice}
          </strong>
        </button>
        <div className="wotr-ph-menu">{menu}</div>
      </header>

      {/* Map */}
      <div ref={mapBoxRef} className={`wotr-ph-map ${waveClass('board', 'slide')}`}>
        <PanZoomStage
          ref={mapRef}
          className="wotr-ph-stage"
          contentWidth={WOTR_MAP_WIDTH}
          contentHeight={WOTR_MAP_HEIGHT}
          bounds={WOTR_PAINTED_BOARD_RECT}
          maxScale={MAP_MAX_SCALE}
        >
          <WotrMiddleEarthBoard
            phone
            state={state}
            selectedRegionId={
              flow?.kind === 'march' && flow.from
                ? flow.from
                : flow?.kind === 'mover' && flow.who
                  ? flow.who.from
                  : isPickingPlace
                    ? null
                    : (card ?? (flow ? null : selectedRegionId))
            }
            pickedRegionIds={picks}
            moveTargets={moveTargets}
            attackTargets={attackTargets}
            fellowshipPos={fellowshipPos}
            mapZoom={1}
            tracksWaveClass={waveClass('tracks', 'drop')}
            onRegionClick={(rid) => pickPlace(rid)}
          />
        </PanZoomStage>
        {news && !flow && !card && !peekBattle && (
          <button type="button" className={`wotr-ph-newsbar is-${opp}`} onClick={() => setSheet('log')}>
            <span>{news.text}</span>
          </button>
        )}
        <div className="wotr-ph-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => mapRef.current?.zoomBy(1.6)}>
            <Plus size={18} />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => mapRef.current?.zoomBy(1 / 1.6)}>
            <Minus size={18} />
          </button>
          <button type="button" aria-label="Show the whole map" onClick={() => mapRef.current?.reset()}>
            <MapIcon size={17} />
          </button>
        </div>
        <div className="wotr-ph-maptools">
          <button type="button" onClick={() => setSheet('places')}>
            <List size={16} /> {isPickingPlace ? `Places (${legalIds.length})` : 'Places'}
          </button>
          <button type="button" onClick={() => setSheet('log')}>
            <ScrollText size={16} /> Log
          </button>
        </div>
      </div>

      {/* Thumb dock */}
      <section className={`wotr-ph-dock is-${me}`} aria-label="Your actions">
        <div className={`wotr-ph-prompt${canAct ? ' is-mine' : ''}`} aria-live="polite">
          <img src={WOTR_CUTOUT_ASSETS.crests[actor ?? me]} alt="" />
          <span>{note ?? prompt}</span>
          <em>Round {state.round}</em>
        </div>
        {!flow && !card && !peekBattle && !state.pendingHandDiscardSide && myDice.length > 0 && (
          <div className={`wotr-ph-dice ${waveClass('dice', 'slide')}`}>
            {myDice.map((d) => (
              <ActionDieView
                key={d.id}
                side={d.side}
                face={d.face}
                selected={isMyAction && selectedDieId === d.id}
                onClick={isMyAction ? () => onSelectDie(d.id) : undefined}
              />
            ))}
          </div>
        )}
        <div ref={panelRef} className="wotr-ph-panel">
          {body}
        </div>
        {foot ? (
          <div className="wotr-ph-foot">
            {foot.back && (
              <button type="button" className="wotr-ph-btn" onClick={foot.back.run}>
                {foot.back.label === 'Back' && <ArrowLeft size={15} />}
                {foot.back.label}
              </button>
            )}
            {foot.go && (
              <button
                type="button"
                className={`wotr-ph-btn is-go${foot.go.danger ? ' is-danger' : ' is-main'}`}
                disabled={!foot.go.ok}
                onClick={foot.go.run}
              >
                {foot.go.label}
              </button>
            )}
          </div>
        ) : (
          <div className={`wotr-ph-handrow ${waveClass('hands', 'slide')}`}>
            <div className="wotr-ph-hand-count" aria-label={`Your hand: ${hand.length} of 6 cards`}>
              <strong>{hand.length}/6</strong>
              <span>hand</span>
            </div>
            <div className="wotr-ph-hand">
              {hand.length === 0 && <span className="wotr-ph-text is-quiet">No cards in hand</span>}
              {hand.map((cid) => (
                <PhoneCardChip
                  key={cid}
                  cardId={cid}
                  isReady={die !== null && canPlayEventCardWithDie(state, die, cid)}
                  onClick={() => onInspectCard(cid)}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {sheet && (
        <WotrPhoneSheet
          state={state}
          me={me}
          sheet={sheet}
          regionId={card ?? selectedRegionId}
          legalMove={moveTargets}
          legalAttack={attackTargets}
          isPicking={isPickingPlace}
          onSheet={setSheet}
          onClose={() => setSheet(null)}
          onPlace={(rid) => {
            setSheet(null);
            if (isPickingPlace) pickPlace(rid, true);
            else {
              clearFlow();
              onSelectRegion(rid);
              setCard(rid);
              glideTo([rid]);
            }
          }}
          onRegionDetails={(rid) => {
            onSelectRegion(rid);
            setCard(rid);
          }}
          onInspectCard={onInspectCard}
          onInspectCharacter={onInspectCharacter}
          onBrowseCards={onBrowseCards}
        />
      )}
    </div>
  );
};

/* ========================================================================== */
/* Details sheet                                                              */
/* ========================================================================== */
const SHEET_TABS: Array<[Sheet, string]> = [
  ['ring', 'Fellowship'],
  ['war', 'Nations'],
  ['sides', 'Players'],
  ['places', 'Places'],
  ['log', 'Log'],
];

const WotrPhoneSheet: React.FC<{
  state: WotrState;
  me: Side;
  sheet: Sheet;
  regionId: string | null;
  legalMove: Set<string>;
  legalAttack: Set<string>;
  isPicking: boolean;
  onSheet: (s: Sheet) => void;
  onClose: () => void;
  onPlace: (rid: string) => void;
  onRegionDetails: (rid: string) => void;
  onInspectCard: (cardId: string) => void;
  onInspectCharacter: (kind: 'companion' | 'minion' | 'ring_bearers', id?: CompanionId | MinionId) => void;
  onBrowseCards: () => void;
}> = ({
  state,
  me,
  sheet,
  regionId,
  legalMove,
  legalAttack,
  isPicking,
  onSheet,
  onClose,
  onPlace,
  onRegionDetails,
  onInspectCard,
  onInspectCharacter,
  onBrowseCards,
}) => {
  const [filter, setFilter] = useState<'legal' | 'mine' | 'theirs' | 'vp' | 'all'>(isPicking ? 'legal' : 'mine');
  const [query, setQuery] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [sheet, regionId, filter]);

  const fel = state.fellowship;
  const regionDef = regionId ? REGION_BY_ID[regionId] : null;

  const placeButton = (rid: string | null) =>
    rid ? (
      <button type="button" className="wotr-ph-btn is-place" onClick={() => onPlace(rid)}>
        <MapPin size={14} /> {placeName(rid)}
      </button>
    ) : null;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = REGIONS.filter((r) => {
      if (q) return r.name.toLowerCase().includes(q);
      const army = state.regions[r.id].army;
      if (filter === 'legal') return legalMove.has(r.id) || legalAttack.has(r.id);
      if (filter === 'mine') return army?.side === me && getArmyUnitCount(army) > 0;
      if (filter === 'theirs') return army?.side === otherSide(me) && getArmyUnitCount(army) > 0;
      if (filter === 'vp') return r.vp > 0;
      return true;
    });
    const keys: Array<NationId | 'wild'> = [...FP_NATIONS, ...SHADOW_NATIONS, 'wild'];
    return keys
      .map((k) => ({ key: k, regions: list.filter((r) => (r.nation ?? 'wild') === k) }))
      .filter((g) => g.regions.length > 0);
  }, [query, filter, state.regions, legalMove, legalAttack, me]);

  const pool = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of state.huntPool) counts.set(t.label, (counts.get(t.label) ?? 0) + 1);
    return [...counts].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [state.huntPool]);

  return (
    <div className="wotr-ph-sheet" role="dialog" aria-modal="true" aria-label="Game details">
      <div className="wotr-ph-sheet-head">
        {sheet === 'region' ? (
          <button type="button" className="wotr-ph-btn" onClick={onClose}>
            <ArrowLeft size={15} /> Back to the map
          </button>
        ) : (
          <div className="wotr-ph-tabs" role="tablist">
            {SHEET_TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={sheet === id}
                className={sheet === id ? 'is-on' : ''}
                onClick={() => onSheet(id)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="wotr-ph-x" aria-label="Close details" onClick={onClose}>
          <X size={19} />
        </button>
      </div>

      <div ref={bodyRef} className={`wotr-ph-sheet-body is-${sheet}`}>
        {sheet === 'region' && regionDef && (
          <RegionMiniaturesPopup
            state={state}
            regionDef={regionDef}
            regionState={state.regions[regionDef.id]}
            onSelectRegion={onRegionDetails}
            onFocusRegion={onPlace}
            onInspectCharacter={onInspectCharacter}
            onClose={onClose}
          />
        )}

        {sheet === 'ring' && (
          <>
            <section className="wotr-ph-box">
              <h3>The Ring-bearers</h3>
              <dl>
                <dt>Place</dt>
                <dd>
                  {fel.mordorStep !== null ? `Mordor, step ${fel.mordorStep} of 5` : placeButton(fel.regionId)}
                </dd>
                {fel.mordorStep === null && (
                  <>
                    <dt>Progress since then</dt>
                    <dd>
                      +{fel.progress} ({fel.revealed ? 'revealed' : 'hidden'})
                    </dd>
                  </>
                )}
                <dt>Corruption (lost at 12)</dt>
                <dd>{fel.corruption}/12</dd>
                <dt>Guide</dt>
                <dd>{COMPANIONS[fel.guideId].name}</dd>
              </dl>
              <div className="wotr-ph-bar">
                <i style={{ width: `${Math.min(100, (fel.corruption / 12) * 100)}%` }} />
              </div>
              <button type="button" className="wotr-ph-btn" onClick={() => onInspectCharacter('ring_bearers')}>
                Frodo &amp; Sam card
              </button>
            </section>
            <section className="wotr-ph-box">
              <h3>The Hunt</h3>
              <dl>
                <dt>Eyes in the Hunt Box</dt>
                <dd>{getShadowEyesInHuntBox(state)}</dd>
                <dt>Fellowship moves this round</dt>
                <dd>{fel.fpDiceInHuntBox}</dd>
                <dt>Hunt hits on</dt>
                <dd>{Math.max(2, 6 - fel.fpDiceInHuntBox)}+</dd>
                <dt>Tiles left in the pool</dt>
                <dd>{state.huntPool.length}</dd>
              </dl>
              <div className="wotr-ph-tags">
                {pool.map(([label, n]) => (
                  <span key={label}>
                    {label}
                    {n > 1 ? ` ×${n}` : ''}
                  </span>
                ))}
              </div>
            </section>
            <section className="wotr-ph-box">
              <h3>Companions and minions</h3>
              {(Object.keys(COMPANIONS) as CompanionId[])
                .filter((c) => state.companions[c].status !== 'available')
                .map((c) => {
                  const rt = state.companions[c];
                  return (
                    <div key={c} className="wotr-ph-hero">
                      <button type="button" className="wotr-ph-btn" onClick={() => onInspectCharacter('companion', c)}>
                        {COMPANIONS[c].name}
                      </button>
                      {rt.status === 'on_map' ? (
                        placeButton(rt.regionId)
                      ) : (
                        <span>
                          {rt.status === 'eliminated' ? 'Fallen' : fel.guideId === c ? 'Guide' : 'In the Fellowship'}
                        </span>
                      )}
                    </div>
                  );
                })}
              {(Object.keys(MINIONS) as MinionId[]).map((m) => (
                <div key={m} className="wotr-ph-hero is-shadow">
                  <button type="button" className="wotr-ph-btn" onClick={() => onInspectCharacter('minion', m)}>
                    {MINIONS[m].name}
                  </button>
                  {state.minions[m].status === 'on_map' ? (
                    placeButton(state.minions[m].regionId)
                  ) : (
                    <span>{state.minions[m].status === 'eliminated' ? 'Fallen' : 'Not in play yet'}</span>
                  )}
                </div>
              ))}
            </section>
          </>
        )}

        {sheet === 'war' && (
          <>
            <section className="wotr-ph-box">
              <h3>Military victory</h3>
              <dl>
                <dt>Free Peoples (win at 4)</dt>
                <dd>{state.fpMilitaryVp}/4 VP</dd>
                <dt>Shadow (wins at 10)</dt>
                <dd>{state.shadowMilitaryVp}/10 VP</dd>
              </dl>
            </section>
            <section className="wotr-ph-box">
              <h3>Political track and reserves</h3>
              {([...FP_NATIONS, ...SHADOW_NATIONS] as NationId[]).map((n) => {
                const p = state.politics[n];
                const r = state.reserves[n];
                return (
                  <div key={n} className="wotr-ph-nation">
                    <Counter src={NATION_META[n].tokenImg} face={p.active ? 'left' : 'right'} />
                    <div>
                      <strong style={{ color: NATION_META[n].color }}>{NATION_META[n].name}</strong>
                      <span>
                        Reserve: {r.regular} Regular, {r.elite} Elite
                        {r.leader > 0 ? `, ${r.leader} ${NATION_META[n].side === 'fp' ? (r.leader === 1 ? 'Leader' : 'Leaders') : 'Nazgûl'}` : ''}
                      </span>
                    </div>
                    <div className={`wotr-ph-steps${p.step === 0 ? ' is-war' : ''}`}>
                      <b>{p.step === 0 ? 'At War' : `${plural(p.step, 'step')} to war`}</b>
                      <span>{p.step === 0 ? 'fights and recruits' : p.active ? 'active' : 'passive'}</span>
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}

        {sheet === 'sides' && (
          <>
            {([me, otherSide(me)] as Side[]).map((s) => {
              const p = state.players[s];
              const dice = state.dice.filter((d) => d.side === s && !d.inHuntBox && !d.used);
              const rings = state.rings.filter((r) => r.owner === s);
              return (
                <section key={s} className={`wotr-ph-box is-${s}`}>
                  <h3>
                    <img src={WOTR_CUTOUT_ASSETS.crests[s]} alt="" /> {p.name}
                    {p.name !== SIDE_NAME[s] ? ` (${SIDE_NAME[s]})` : ''}
                  </h3>
                  <dl>
                    <dt>Cards in hand</dt>
                    <dd>{p.hand.length}/6</dd>
                    <dt>Decks</dt>
                    <dd>
                      {p.characterDeck.length} Character, {p.strategyDeck.length} Strategy
                    </dd>
                    <dt>Discard pile</dt>
                    <dd>{p.discard.length}</dd>
                    <dt>Elven Rings</dt>
                    <dd>{rings.length ? rings.map((r) => r.name).join(', ') : 'none'}</dd>
                  </dl>
                  <div className="wotr-ph-dice is-static">
                    {dice.length === 0 && <span className="wotr-ph-text is-quiet">No unused Action dice</span>}
                    {dice.map((d) => (
                      <ActionDieView key={d.id} side={s} face={d.face} />
                    ))}
                  </div>
                  {p.tableCards.length > 0 && (
                    <div className="wotr-ph-grid">
                      {p.tableCards.map((cid) => (
                        <PhoneCardChip key={cid} cardId={cid} onClick={() => onInspectCard(cid)} />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            <section className="wotr-ph-box is-row">
              <button type="button" className="wotr-ph-btn" onClick={onBrowseCards}>
                Browse all 96 cards
              </button>
              <SeedBadge seed={state.seed} />
            </section>
          </>
        )}

        {sheet === 'places' && (
          <>
            <label className="wotr-ph-search">
              <Search size={16} />
              <input value={query} placeholder="Find a region" aria-label="Find a region" onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="wotr-ph-filters">
              {(
                [
                  ...(isPicking ? [['legal', 'Legal now']] : []),
                  ['mine', 'Your armies'],
                  ['theirs', 'Enemy armies'],
                  ['vp', 'Victory cities'],
                  ['all', 'All'],
                ] as Array<[typeof filter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={!query && filter === id ? 'is-on' : ''}
                  onClick={() => {
                    setQuery('');
                    setFilter(id);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {groups.length === 0 && <p className="wotr-ph-text">No region matches.</p>}
            {groups.map((g) => (
              <section key={g.key} className="wotr-ph-group">
                <h3>
                  {g.key !== 'wild' && <Counter src={NATION_META[g.key].tokenImg} />}
                  {g.key === 'wild' ? 'Neutral lands' : NATION_META[g.key].name}
                </h3>
                {g.regions.map((r) => {
                  const reg = state.regions[r.id];
                  const n = getArmyUnitCount(reg.army);
                  const siege = getArmyUnitCount(reg.besiegedArmy);
                  const isAtk = legalAttack.has(r.id);
                  const isMove = legalMove.has(r.id);
                  return (
                    <button key={r.id} type="button" className="wotr-ph-row" onClick={() => onPlace(r.id)}>
                      <span>
                        <strong>{r.name}</strong>
                        {r.settlement && (
                          <small>
                            {r.settlement}
                            {r.vp ? `, ${r.vp} VP` : ''}
                          </small>
                        )}
                      </span>
                      {isPicking && (isAtk || isMove) && <em className={isAtk ? 'is-attack' : ''}>{isAtk ? 'Attack' : 'Legal'}</em>}
                      {reg.control && reg.control !== r.nativeSide && r.nativeSide && <em className="is-attack">Captured</em>}
                      {siege > 0 && reg.besiegedArmy && <b className={`is-${reg.besiegedArmy.side}`}>{siege} besieged</b>}
                      {n > 0 && reg.army && <b className={`is-${reg.army.side}`}>{n}</b>}
                    </button>
                  );
                })}
              </section>
            ))}
          </>
        )}

        {sheet === 'log' &&
          state.log.slice(0, 80).map((e) => (
            <p key={e.id} className={`wotr-ph-text is-${e.side}`}>
              <small>R{e.round}</small> {e.text}
            </p>
          ))}
      </div>
    </div>
  );
};
