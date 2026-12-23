import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Map as MapIcon, Maximize2, Sparkles, Undo2, X, ZoomIn } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { boardSize, HothBoard, hexCenter, hexSize, type HothBoardProps } from './HothBoard';
import { HothHelpCard, TERRAIN_HELP_DETAILS, UNIT_HELP_META } from './HothHelpCard';
import {
  getHothCardImage,
  getHothUnitMiniImage,
  HOTH_DIE_FACE_IMG,
  HOTH_EMBLEM_IMG,
  HOTH_MEDAL_IMG,
  HOTH_STRUCT_IMG,
  HOTH_TERRAIN_IMG,
} from './hothAssets';
import { HOTH_DELUXE_ASSETS } from './hothCutoutAssets';
import { shotOdds } from './hothOdds';
import { publicLogText } from './tvStatus';
import {
  airReady,
  attacksRemaining,
  attackUnit,
  callAirSupport,
  canEvacuate,
  canExit,
  cancelAim,
  canLeaveOfficer,
  canOrderUnit,
  canPassForAttrition,
  canSkipDeploy,
  cardDef,
  cardLabel,
  chooseAimTarget,
  chooseSection,
  confirmFleet,
  deployUnit,
  endTurn,
  evacuateOfficer,
  exitUnit,
  fireIonCannon,
  hexDistance,
  hexKey,
  leaderName,
  leaveOfficer,
  legalDeployHexes,
  legalTargets,
  lockMovement,
  lockOrders,
  moveUnit,
  orderLimit,
  passForAttrition,
  playCampaign,
  playCommand,
  reachableHexes,
  resolveStrike,
  SCENARIO_BY_ID,
  skipBreakthrough,
  skipDeploy,
  takeBreakthrough,
  toggleOrder,
  UNIT_STATS,
  type FieldUnit,
  type HothPlayer,
  type HothState,
  type Side,
  type StepResult,
  type UnitKind,
} from './hothEngine';

export interface PhoneCard {
  uid: string;
  playable: boolean;
  selected: boolean;
  onClick?: () => void;
}

type Sheet = 'overview' | 'hand' | 'support' | 'unit';

export interface HothPhoneTableProps {
  /** The battlefield is on a TV: show the hand, and the map only when a move needs it. */
  handheld: boolean;
  state: HothState;
  menu: React.ReactNode;
  /** The seat this phone belongs to; null while the hand is covered or for a spectator. */
  viewer: HothPlayer | null;
  acting: HothPlayer;
  canAct: boolean;
  covered: boolean;
  waiting: boolean;
  settingUp: boolean;
  onSkipSetup: () => void;
  cards: PhoneCard[];
  fleetPick: string[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  errorMsg: string | null;
  commit: (result: StepResult) => void;
  canUndo: boolean;
  onUndo: () => void;
  onReveal: () => void;
  onZoomCard: (side: Side, uid: string) => void;
  onRules: (tab: 'summary' | 'terrain' | 'units') => void;
  onRematch: () => void;
  onLeave: () => void;
  leaveLabel: string;
  campaignReady: (uid: string) => boolean;
  boardFx: Pick<HothBoardProps, 'activeRollPulse' | 'unitsWaveClass' | 'unitsItemStyle'>;
}

/** Hexes narrower than this on screen are hard to hit, so the map glides in on the units that matter. */
const MIN_HEX_PX = 33;
const COMFY_HEX_PX = 42;

const NO_IDS: Set<string> = new Set();

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (p: number) => (p > 0 && p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`);

/** When a one-use support card may be played, in plain words. */
function supportTiming(uid: string): string {
  switch (cardDef(uid).campaign) {
    case 'special-orders':
      return 'Play it before your order, once you have a discard pile';
    case 'reserve':
      return 'Play it before your order';
    case 'air-support':
    case 'desperate':
      return 'Play it before your order, while moving, or while attacking';
    case 'combat-experience':
    case 'reroll':
      return 'Play it while moving or attacking';
    case 'scout':
      return 'Play it while choosing units to order';
    case 'incursion':
    case 'rout':
      return 'Play it while attacking';
    default:
      return 'Play it right after your attack forces a retreat';
  }
}

/** What an order card would let you do, tried on a copy of the state. */
function previewCard(state: HothState, uid: string): { ids: Set<string>; note: string } {
  const res = playCommand(state, uid);
  if (!res.ok) return { ids: NO_IDS, note: res.error };
  const next = res.state;
  const able = (s: HothState) =>
    s.units.filter((u) => s.orderedIds.includes(u.id) || canOrderUnit(s, u.id)).map((u) => u.id);
  if (next.phase === 'choose-section') {
    const ids = new Set(
      (['left', 'center', 'right'] as const).flatMap((section) => {
        const picked = chooseSection(next, section);
        return picked.ok ? able(picked.state) : [];
      })
    );
    return { ids, note: 'You pick the left, center or right section next.' };
  }
  if (next.phase === 'strike') return { ids: NO_IDS, note: 'You pick the enemy target next.' };
  if (next.phase === 'fleet') return { ids: NO_IDS, note: 'You pick the cards to swap next.' };
  const ids = new Set(able(next));
  if (next.fallbackOrder) return { ids, note: 'No unit fits this card, so it orders any 1 unit instead.' };
  const limit = orderLimit(next);
  return {
    ids,
    note:
      ids.size === 0
        ? 'No unit can take this order now.'
        : ids.size <= limit
        ? `Orders ${plural(ids.size, 'unit')}, lit on the map.`
        : `Orders up to ${limit} of the ${ids.size} units lit on the map.`,
  };
}

const medalText = (p: HothPlayer) =>
  p.medalGoal < 99 ? `${p.medals} of ${p.medalGoal} medals` : `${plural(p.medals, 'medal')} (wins by the mission goal)`;

const unitName = (u: FieldUnit) => UNIT_STATS[u.kind].name;

export const HothPhoneTable: React.FC<HothPhoneTableProps> = ({
  handheld,
  state,
  menu,
  viewer,
  acting,
  canAct,
  covered,
  waiting,
  settingUp,
  onSkipSetup,
  cards,
  fleetPick,
  selectedId,
  onSelect,
  errorMsg,
  commit,
  canUndo,
  onUndo,
  onReveal,
  onZoomCard,
  onRules,
  onRematch,
  onLeave,
  leaveLabel,
  campaignReady,
  boardFx,
}) => {
  const mapRef = useRef<PanZoomHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoomedIn, setZoomedIn] = useState(false);
  const [cardUid, setCardUid] = useState<string | null>(null);
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [pick, setPick] = useState<{ col: number; row: number } | null>(null);
  const [endArmed, setEndArmed] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [previewKind, setPreviewKind] = useState<UnitKind | null>(null);

  const [mapChoice, setMapChoice] = useState<boolean | null>(null);

  const { phase } = state;
  const usesMap =
    canAct &&
    (Boolean(state.aim) ||
      ['choose-section', 'order', 'move', 'relocate', 'battle', 'strike', 'deploy'].includes(phase));
  const mapShown = !handheld || (mapChoice ?? usesMap);
  const logText = (text: string) => (handheld ? publicLogText(text) : text);
  const actor = state.players[state.active];
  const scenario = SCENARIO_BY_ID[state.setup.scenarioId];

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setPick(null);
    setEndArmed(false);
  }, [state, selectedId]);
  useEffect(() => {
    // On a TV player's phone, reading a card survives the other side's steps.
    if (!handheld || canAct) setCardUid(null);
    setInfoKey(null);
    setSheet(null);
  }, [state.turn, state.active, phase, covered]);
  useEffect(() => setMapChoice(null), [state.turn, phase, usesMap]);

  /* ---------- Map geometry: the whole battlefield, centred in the stage ---------- */
  const board = boardSize(state);
  const hex = hexSize(state);
  const crop: PanZoomRect = { x: 16, y: 10, width: board.width - 20, height: board.height - 22 };
  const fit = size.w && size.h ? Math.min(size.w / crop.width, size.h / crop.height) : 0.7;
  const bounds = useMemo<PanZoomRect>(() => {
    const width = size.w ? size.w / fit : crop.width;
    const height = size.h ? size.h / fit : crop.height;
    return {
      x: crop.x + crop.width / 2 - width / 2,
      y: crop.y + crop.height / 2 - height / 2,
      width,
      height,
    };
  }, [size.w, size.h, fit, crop.x, crop.y, crop.width, crop.height]);

  const unitAt = (col: number, row: number) =>
    state.units.find((u) => u.col === col && u.row === row && u.figures > 0) ?? null;
  const structureAt = (col: number, row: number) =>
    state.structures.find((s) => s.alive && s.col === col && s.row === row) ?? null;

  const selected = state.units.find((u) => u.id === selectedId && u.figures > 0) ?? null;
  const moving = phase === 'move' || phase === 'relocate';
  const reach = useMemo(
    () => (canAct && moving && selectedId ? reachableHexes(state, selectedId) : []),
    [state, canAct, moving, selectedId]
  );
  const rushedKeys = useMemo(
    () =>
      new Set(phase === 'move' ? reach.filter((h) => h.rushed).map((h) => hexKey(h.col, h.row)) : []),
    [reach, phase]
  );
  const preview = useMemo(
    () =>
      canAct && phase === 'play' && cardUid && cards.some((c) => c.uid === cardUid && c.playable)
        ? previewCard(state, cardUid)
        : null,
    [state, canAct, phase, cardUid, cards]
  );
  const aimIds = useMemo(
    () =>
      canAct && state.aim
        ? state.units.filter((u) => chooseAimTarget(state, u.id).ok).map((u) => u.id)
        : [],
    [state, canAct]
  );

  /** Own units that can still do something in this phase. */
  const readyIds = useMemo(() => {
    const ids = new Set<string>();
    if (!canAct) return ids;
    for (const u of state.units) {
      if (u.figures <= 0 || u.side !== actor.side) continue;
      const ok =
        phase === 'order'
          ? canOrderUnit(state, u.id)
          : phase === 'move'
          ? state.orderedIds.includes(u.id) &&
            !state.moved[u.id] &&
            (reachableHexes(state, u.id).length > 0 || canExit(state, u.id) || canEvacuate(state, u.id))
          : phase === 'relocate'
          ? state.attacked.includes(u.id) &&
            !state.relocatedIds.includes(u.id) &&
            reachableHexes(state, u.id).length > 0
          : phase === 'battle'
          ? state.orderedIds.includes(u.id) && legalTargets(state, u.id).length > 0
          : false;
      if (ok) ids.add(u.id);
    }
    return ids;
  }, [state, canAct, phase, actor.side]);

  const targets = useMemo(
    () =>
      canAct && phase === 'battle' && selectedId
        ? legalTargets(state, selectedId).flatMap((id) => {
            const spot =
              state.units.find((u) => u.id === id) ?? state.structures.find((s) => s.id === id);
            return spot ? [{ id, col: spot.col, row: spot.row, odds: shotOdds(state, selectedId, id) }] : [];
          })
        : [],
    [state, canAct, phase, selectedId]
  );
  const strikeTargets = useMemo(
    () =>
      canAct && phase === 'strike'
        ? state.units
            .filter((u) => u.figures > 0 && u.side !== actor.side && !state.strike?.struck.includes(u.id))
            .map((u) => ({ id: u.id, col: u.col, row: u.row, odds: shotOdds(state, null, u.id) }))
        : [],
    [state, canAct, phase, actor.side]
  );

  /* ---------- Glide in only when the opening view is too small to tap (wide mission, small phones) ---------- */
  const focusRect = useMemo<PanZoomRect | null>(() => {
    const hexW = hex * Math.sqrt(3);
    if (!canAct || !size.w || hexW * fit >= MIN_HEX_PX) return null;
    const pts =
      selected && moving
        ? [selected, ...reach]
        : selected && phase === 'battle'
        ? [selected, ...targets]
        : phase === 'deploy'
        ? legalDeployHexes(state)
        : state.units.filter((u) => readyIds.has(u.id));
    if (pts.length === 0) return null;
    const xy = pts.map((p) => hexCenter(state, p.col, p.row));
    const pad = hex * 1.15;
    const x0 = Math.min(...xy.map((p) => p.x)) - pad;
    const x1 = Math.max(...xy.map((p) => p.x)) + pad;
    const y0 = Math.min(...xy.map((p) => p.y)) - pad;
    const y1 = Math.max(...xy.map((p) => p.y)) + pad;
    const scale = COMFY_HEX_PX / hexW;
    const width = Math.max(x1 - x0, size.w / scale);
    const height = Math.max(y1 - y0, size.h / scale);
    return { x: (x0 + x1) / 2 - width / 2, y: (y0 + y1) / 2 - height / 2, width, height };
    // Ordering more units must not move the map under the player's finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAct, phase, selectedId, size.w, size.h, fit, state.turn]);

  useEffect(() => {
    if (focusRect) mapRef.current?.focus(focusRect);
    else mapRef.current?.reset();
    setZoomedIn(false);
    // Only a resize or the map opening moves the view here; PanZoomStage follows focusRect itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

  /* ---------- Taps ---------- */
  const tapHex = (col: number, row: number) => {
    const key = hexKey(col, row);
    const unit = unitAt(col, row);
    setInfoKey(key);
    setPreviewKind(null);
    setPick(null);
    if (!canAct) return;
    if (state.aim) {
      if (unit && aimIds.includes(unit.id)) setPick({ col, row });
      return;
    }
    if (phase === 'deploy') {
      if (legalDeployHexes(state).some((h) => h.col === col && h.row === row)) setPick({ col, row });
      return;
    }
    if (phase === 'strike') {
      if (strikeTargets.some((t) => t.col === col && t.row === row)) setPick({ col, row });
      return;
    }
    if (phase === 'order') {
      if (unit && unit.side === actor.side) commit(toggleOrder(state, unit.id));
      return;
    }
    if (moving) {
      if (selected && reach.some((h) => h.col === col && h.row === row)) {
        commit(moveUnit(state, selected.id, col, row));
        onSelect(null);
      } else if (unit && readyIds.has(unit.id)) {
        onSelect(unit.id === selectedId ? null : unit.id);
      }
      return;
    }
    if (phase === 'battle' && !state.breakthrough) {
      if (selected && targets.some((t) => t.col === col && t.row === row)) setPick({ col, row });
      else if (unit && readyIds.has(unit.id)) onSelect(unit.id === selectedId ? null : unit.id);
    }
  };

  const pickedUnit = pick ? unitAt(pick.col, pick.row) : null;
  const pickedStructure = pick ? structureAt(pick.col, pick.row) : null;
  const pickedShot = pick
    ? [...targets, ...strikeTargets].find((t) => t.col === pick.col && t.row === pick.row) ?? null
    : null;

  const confirmPick = () => {
    if (!pick) return;
    if (state.aim) {
      if (pickedUnit) commit(chooseAimTarget(state, pickedUnit.id));
    } else if (phase === 'deploy') {
      commit(deployUnit(state, pick.col, pick.row));
    } else if (phase === 'strike') {
      if (pickedShot) commit(resolveStrike(state, pickedShot.id));
    } else if (phase === 'battle' && selectedId && pickedShot) {
      const res = attackUnit(state, selectedId, pickedShot.id);
      commit(res);
      if (res.ok && attacksRemaining(res.state, selectedId) <= 0) onSelect(null);
    }
    setPick(null);
    setInfoKey(null);
  };

  /* ---------- Words ---------- */
  const order = state.pendingCardId && phase !== 'play' ? state.pendingCardId : null;
  const limit = orderLimit(state);
  const ready = readyIds.size;
  const cardVerb =
    phase === 'ridge-discard'
      ? 'Discard'
      : phase === 'pick-discard'
      ? 'Take back'
      : phase === 'pick-recon'
      ? 'Keep'
      : 'Play';
  const picksCard =
    canAct && !state.aim && ['play', 'ridge-discard', 'pick-discard', 'pick-recon', 'fleet'].includes(phase);

  const prompt =
    phase === 'over'
      ? 'The battle is over.'
      : covered
      ? `Pass the phone to ${acting.name}.`
      : waiting
      ? `Waiting for ${acting.name}…`
      : settingUp
      ? 'Setting up the battlefield…'
      : state.aim === 'reserve'
      ? 'Tap one of your units to restore it to full strength.'
      : state.aim === 'desperate'
      ? 'Tap an infantry unit with 1 figure left.'
      : state.breakthrough
      ? 'Your shock troopers may advance into the hex they cleared.'
      : phase === 'play'
      ? cardUid
        ? 'Play this card, or tap another one to read it.'
        : 'Tap a command card to read it, then play one.'
      : phase === 'choose-section'
      ? 'Which section gets this order?'
      : phase === 'order'
      ? state.orderedIds.length >= limit
        ? 'All set. Confirm your orders, or tap a unit to take its order back.'
        : `Tap up to ${plural(limit, 'lit unit')} to order.`
      : phase === 'move'
      ? selected
        ? rushedKeys.size > 0
          ? 'Tap a hex. Green: move, can still fire. Orange: move, no attack.'
          : 'Tap a green hex to move there.'
        : ready > 0
        ? 'Tap a lit unit to move it, or go on to attacks.'
        : 'No more moves. Go on to attacks.'
      : phase === 'relocate'
      ? selected
        ? 'Tap a green hex 1 step away.'
        : ready > 0
        ? 'Units that attacked may move 1 hex. Tap one, or end your turn.'
        : 'Nothing left to move. End your turn.'
      : phase === 'strike'
      ? `Tap an enemy unit to strike (${state.strike?.targetsLeft ?? 1} left).`
      : phase === 'fleet'
      ? 'Tap up to 3 cards to swap. You draw 1 more than you discard.'
      : phase === 'pick-discard'
      ? 'Take 1 card back from your discard pile.'
      : phase === 'pick-recon'
      ? 'Recon: keep 1 of these 2 cards.'
      : phase === 'deploy'
      ? state.deploy?.kind === 'atat'
        ? 'Tap a green hex next to an AT-AT to land Snowtroopers.'
        : 'Tap a green hex to bring in reinforcements.'
      : phase === 'ridge-discard'
      ? 'You lost the ridge. Discard 1 card.'
      : pick
      ? 'Check the odds, then fire.'
      : selected
      ? `Tap a red target (${targets.length} in range).`
      : ready > 0
      ? 'Tap a lit unit, then tap its target.'
      : 'No unit has a target. End your turn.';

  const step =
    phase === 'over'
      ? 'Battle over'
      : phase === 'order'
      ? `Orders ${state.orderedIds.length}/${limit}`
      : moving || phase === 'deploy'
      ? 'Move'
      : phase === 'battle' || phase === 'strike'
      ? 'Attack'
      : 'Command';
  const counters = [
    scenario.ion ? `Ion ${state.ionCharge}/${scenario.ion.need}` : null,
    state.airTokens > 0 || (state.setup.scenarioId === 'outpost-attack' && !state.airUsed)
      ? `Air reserve ${state.airTokens}`
      : null,
    state.respawnNow + state.respawnNext > 0 ? `Replacements ${state.respawnNow + state.respawnNext}` : null,
  ].filter(Boolean);

  /* ---------- Buttons ---------- */
  type Action = { label: string; run: () => void; disabled?: boolean };
  const extras: Action[] = [];
  let primary: Action | null = null;
  let cancel: Action | null = null;
  const chosenCard = cards.find((c) => c.uid === cardUid) ?? null;

  if (phase === 'over') {
    primary = { label: 'Rematch', run: onRematch };
    extras.push({ label: leaveLabel, run: onLeave });
  } else if (covered) {
    primary = { label: `I am ${acting.name}: show my hand`, run: onReveal };
  } else if (settingUp) {
    primary = { label: 'Skip setup', run: onSkipSetup };
  } else if (canAct) {
    if (state.aim) {
      primary = {
        label: pickedUnit ? `Choose ${unitName(pickedUnit)}` : 'Tap a unit first',
        run: confirmPick,
        disabled: !pickedUnit,
      };
      cancel = { label: 'Cancel', run: () => commit(cancelAim(state)) };
    } else if (state.breakthrough) {
      primary = { label: 'Advance', run: () => commit(takeBreakthrough(state)) };
      cancel = { label: 'Hold position', run: () => commit(skipBreakthrough(state)) };
    } else if (phase === 'fleet') {
      primary = {
        label: `Discard ${fleetPick.length}, draw ${fleetPick.length + 1}`,
        run: () => commit(confirmFleet(state, fleetPick)),
      };
    } else if (picksCard) {
      primary = {
        label: !chosenCard
          ? 'Tap a card first'
          : chosenCard.playable
          ? `${cardVerb} ${cardLabel(chosenCard.uid).name}`
          : 'Cannot play this now',
        run: () => chosenCard?.onClick?.(),
        disabled: !chosenCard?.playable,
      };
    } else if (phase === 'order') {
      primary = {
        label: `Confirm orders (${state.orderedIds.length}/${limit})`,
        run: () => commit(lockOrders(state)),
        disabled: state.orderedIds.length === 0,
      };
    } else if (phase === 'deploy') {
      primary = {
        label: pick ? `Deploy ${state.deploy ? UNIT_STATS[state.deploy.unitKind].name : 'here'}` : 'Tap a green hex',
        run: confirmPick,
        disabled: !pick,
      };
      if (canSkipDeploy(state)) {
        cancel = {
          label: state.deploy?.kind === 'atat' ? 'Skip' : 'Continue',
          run: () => commit(skipDeploy(state)),
        };
      }
    } else if (phase === 'strike') {
      primary = {
        label: pickedShot ? `Strike (${plural(pickedShot.odds?.dice ?? 0, 'die', 'dice')})` : 'Tap an enemy unit',
        run: confirmPick,
        disabled: !pickedShot,
      };
    } else if (phase === 'move') {
      if (selected) cancel = { label: 'Cancel', run: () => onSelect(null) };
      primary = { label: 'Go to attacks', run: () => commit(lockMovement(state)) };
    } else if (phase === 'battle' && pickedShot) {
      primary = { label: `Fire ${plural(pickedShot.odds?.dice ?? 0, 'die', 'dice')}`, run: confirmPick };
      cancel = { label: 'Cancel', run: () => setPick(null) };
    } else if (phase === 'battle' || phase === 'relocate') {
      if (selected) cancel = { label: 'Cancel', run: () => onSelect(null) };
      const unused = phase === 'battle' ? ready : 0;
      primary = {
        label: endArmed ? `End turn? ${plural(unused, 'unit')} can still fire` : 'End turn',
        run: () => {
          if (unused > 0 && !endArmed) setEndArmed(true);
          else commit(endTurn(state));
        },
      };
    }

    if (!state.aim) {
      if (phase === 'play' && actor.side === 'rebel' && scenario.ion && state.ionCharge >= scenario.ion.need) {
        extras.push({ label: 'Fire the ion cannon', run: () => commit(fireIonCannon(state)) });
      }
      if (airReady(state)) {
        extras.push({ label: 'Deploy reserve speeders', run: () => commit(callAirSupport(state)) });
      }
      if (canPassForAttrition(state)) {
        extras.push({ label: 'Pass and thin your hand', run: () => commit(passForAttrition(state)) });
      }
      if (phase === 'move' && selected) {
        if (canExit(state, selected.id)) {
          extras.push({ label: 'Leave the map', run: () => commit(exitUnit(state, selected.id)) });
        }
        if (canEvacuate(state, selected.id)) {
          extras.push({ label: 'Evacuate the officer', run: () => commit(evacuateOfficer(state, selected.id)) });
        }
      }
      if (canLeaveOfficer(state)) {
        extras.push({ label: 'Leave the officer here', run: () => commit(leaveOfficer(state)) });
      }
    }
  }

  if (handheld && usesMap && !mapShown) {
    primary = { label: 'Show the map', run: () => setMapChoice(true) };
    cancel = null;
  }

  const supportCards = viewer?.campaign ?? [];
  const supportUsable =
    canAct && viewer?.side === actor.side && phase !== 'ridge-discard' && phase !== 'deploy';
  const supportReady = supportUsable ? supportCards.filter(campaignReady).length : 0;

  /* ---------- Pieces of the side panel ---------- */
  const readCard = (card: PhoneCard) => {
    setCardUid(card.uid);
    setInfoKey(null);
    if (phase === 'fleet' && canAct) card.onClick?.();
  };

  const cardSide: Side = phase === 'ridge-discard' && canAct ? acting.side : viewer?.side ?? acting.side;

  const cardRow = (
    <div className={`hoth-ph-cards${cards.length > 6 ? ' is-many' : ''}`}>
      {cards.map((card) => (
        <button
          key={card.uid}
          type="button"
          aria-pressed={picksCard ? card.uid === cardUid || card.selected : undefined}
          aria-label={`Read ${cardLabel(card.uid).name}`}
          className={`hoth-ph-card${card.uid === cardUid ? ' is-on' : ''}${card.selected ? ' is-marked' : ''}${
            picksCard && !card.playable ? ' is-off' : ''
          }`}
          onClick={() => readCard(card)}
        >
          <img src={getHothCardImage(cardSide, cardDef(card.uid).id)} alt="" draggable={false} />
          {card.selected && <span>Swap</span>}
        </button>
      ))}
      {cards.length === 0 && <p className="hoth-ph-quiet">No command cards in hand.</p>}
    </div>
  );

  const cardText = chosenCard && (
    <div className="hoth-ph-read">
      <div>
        <strong>{cardLabel(chosenCard.uid).name}</strong>
        <p>{cardLabel(chosenCard.uid).text}</p>
        {preview && <p className="hoth-ph-note">{preview.note}</p>}
        {picksCard && !chosenCard.playable && (
          <p className="hoth-ph-note">No unit of yours can use it right now.</p>
        )}
      </div>
      <button
        type="button"
        className="hoth-ph-icon"
        aria-label={`Enlarge ${cardLabel(chosenCard.uid).name}`}
        onClick={() => onZoomCard(cardSide, chosenCard.uid)}
      >
        <ZoomIn size={17} />
      </button>
    </div>
  );

  const orderStrip = order && phase !== 'fleet' && (
    <button type="button" className="hoth-ph-order" onClick={() => onZoomCard(actor.side, order)}>
      <img src={getHothCardImage(actor.side, cardDef(order).id)} alt="" />
      <span>
        <strong>{cardLabel(order).name}</strong> {cardLabel(order).text}
      </span>
    </button>
  );

  const unitStatus = (u: FieldUnit): string => {
    if (phase === 'order') return state.orderedIds.includes(u.id) ? 'Ordered' : 'Order';
    if (phase === 'move') {
      const m = state.moved[u.id];
      return m ? (m.rushed ? 'No attack' : 'Moved') : readyIds.has(u.id) ? 'Move' : 'Stays';
    }
    if (phase === 'relocate') {
      return state.relocatedIds.includes(u.id) ? 'Moved' : readyIds.has(u.id) ? 'Move' : 'Stays';
    }
    if (readyIds.has(u.id)) return 'Fire';
    if (state.moved[u.id]?.rushed) return 'Moved far';
    return state.attacked.includes(u.id) ? 'Fired' : 'No target';
  };

  const listed = !canAct
    ? []
    : state.units.filter(
        (u) =>
          u.figures > 0 &&
          u.side === actor.side &&
          (state.orderedIds.includes(u.id) || (phase === 'order' && readyIds.has(u.id)))
      );
  const unitChips = ['order', 'move', 'relocate', 'battle'].includes(phase) && listed.length > 0 && (
    <div className="hoth-ph-units">
      {listed.map((u) => {
        const can = readyIds.has(u.id) || phase === 'order';
        const on = phase === 'order' ? state.orderedIds.includes(u.id) : u.id === selectedId;
        return (
          <button
            key={u.id}
            type="button"
            className={`hoth-ph-unit is-${u.side}${on ? ' is-on' : ''}${can ? '' : ' is-done'}`}
            aria-pressed={on}
            aria-label={`${unitName(u)}, ${plural(u.figures, 'figure')}: ${unitStatus(u)}`}
            onClick={() => {
              if (phase === 'order' || can) tapHex(u.col, u.row);
              else setInfoKey(hexKey(u.col, u.row));
            }}
          >
            <img src={getHothUnitMiniImage(u.kind, u.figures)} alt="" />
            <span>
              {u.figures}/{UNIT_STATS[u.kind].figures}
            </span>
            <small>{unitStatus(u)}</small>
          </button>
        );
      })}
    </div>
  );

  const infoCoords = (() => {
    if (!infoKey) return null;
    const [col, row] = infoKey.split(',').map(Number);
    return { col: col!, row: row! };
  })();
  const infoUnit = infoCoords ? unitAt(infoCoords.col, infoCoords.row) : null;
  const infoStructure = infoCoords ? structureAt(infoCoords.col, infoCoords.row) : null;
  const infoTerrain = infoKey ? state.terrain[infoKey] ?? 'open' : null;

  const info = infoCoords && infoTerrain && (
    <button type="button" className="hoth-ph-info" onClick={() => setSheet('unit')}>
      <u>More</u>
      {infoUnit ? (
        <img className={`is-${infoUnit.side}`} src={getHothUnitMiniImage(infoUnit.kind, infoUnit.figures)} alt="" />
      ) : infoStructure ? (
        <img className="is-rebel" src={HOTH_STRUCT_IMG[infoStructure.kind]} alt="" />
      ) : HOTH_TERRAIN_IMG[infoTerrain] ? (
        <img src={HOTH_TERRAIN_IMG[infoTerrain]} alt="" />
      ) : null}
      <span>
        {infoUnit ? (
          <>
            <strong className={`is-${infoUnit.side}`}>
              {unitName(infoUnit)} {infoUnit.figures}/{UNIT_STATS[infoUnit.kind].figures}
            </strong>
            <i>
              Attack dice {UNIT_STATS[infoUnit.kind].dice.slice(1).join('/')} at range{' '}
              {UNIT_STATS[infoUnit.kind].dice.slice(1).map((_, i) => i + 1).join('/')}
            </i>
            <i>
              {infoUnit.badge === 'elite' && UNIT_STATS[infoUnit.kind].unitClass === 'infantry'
                ? 'Elite: move 2 and attack'
                : UNIT_HELP_META[infoUnit.kind].moveSummary.replace(/\s+\/\s+/, ', or ')}
            </i>
            <i>
              Worth {plural(infoUnit.medalValue, 'medal')}
              {infoUnit.pinned ? ' · Cannot attack until it moves out' : ''}
              {infoTerrain !== 'open' ? ` · On: ${TERRAIN_HELP_DETAILS[infoTerrain].title}` : ''}
            </i>
          </>
        ) : infoStructure ? (
          <>
            <strong className="is-rebel">
              {infoStructure.kind === 'ion' ? 'Ion cannon' : 'Shield generator'}
            </strong>
            <i>Destroyed by a single Blast.</i>
          </>
        ) : (
          <>
            <strong>{TERRAIN_HELP_DETAILS[infoTerrain].title}</strong>
            <i>{TERRAIN_HELP_DETAILS[infoTerrain].movement ?? TERRAIN_HELP_DETAILS[infoTerrain].protection}</i>
            {infoTerrain !== 'open' && TERRAIN_HELP_DETAILS[infoTerrain].movement && (
              <i>{TERRAIN_HELP_DETAILS[infoTerrain].protection ?? TERRAIN_HELP_DETAILS[infoTerrain].los}</i>
            )}
          </>
        )}
      </span>
    </button>
  );

  const targetName = (id: string) => {
    const u = state.units.find((x) => x.id === id);
    if (u) return `${unitName(u)} ${u.figures}/${UNIT_STATS[u.kind].figures}`;
    return state.structures.find((s) => s.id === id)?.kind === 'ion' ? 'Ion cannon' : 'Shield generator';
  };

  const targetRows = [...targets, ...strikeTargets];
  const targetList = targetRows.length > 0 && !pick && (
    <div className="hoth-ph-targets">
      {targetRows.map((t) => (
        <button key={t.id} type="button" onClick={() => tapHex(t.col, t.row)}>
          <strong>{targetName(t.id)}</strong>
          <span>
            {selected ? `Range ${hexDistance(selected, t)} · ` : ''}
            {plural(t.odds?.dice ?? 0, 'die', 'dice')} · {pct(t.odds?.hit ?? 0)} to hit
          </span>
        </button>
      ))}
    </div>
  );

  const odds = pickedShot?.odds;
  const shotPreview = pickedShot && odds && (
    <div className="hoth-ph-shot">
      <strong>
        {selected ? `${unitName(selected)} fire on ` : 'Strike '}
        <em>{targetName(pickedShot.id)}</em>
      </strong>
      <div className="hoth-ph-odds">
        <span>
          <b>{odds.dice}</b> {odds.dice === 1 ? 'die' : 'dice'}
          {selected ? `, range ${hexDistance(selected, pickedShot)}` : ''}
        </span>
        <span>
          <b>{pct(odds.hit)}</b> {odds.walker ? 'to destroy' : 'to hit'}
        </span>
        {!odds.walker && pickedUnit && pickedUnit.figures > 1 && odds.destroy > 0 && (
          <span>
            <b>{pct(odds.destroy)}</b> to wipe out
          </span>
        )}
        {odds.retreat > 0 && (
          <span>
            <b>{pct(odds.retreat)}</b> retreat
          </span>
        )}
      </div>
      <p>
        Hits on
        {odds.hitFaces.map((f) => (
          <img key={f} src={HOTH_DIE_FACE_IMG[f]} alt={f} />
        ))}
        {odds.walker
          ? 'then a second roll must show a Blast. It counts that in the odds.'
          : pickedStructure
          ? 'Any hit destroys it.'
          : 'Each hit removes 1 figure.'}
      </p>
    </div>
  );

  const roll = state.lastRoll;
  const rollCard = roll && (
    <div className="hoth-ph-roll" aria-label="Last attack">
      <div>
        {roll.faces.map((f, i) => (
          <img key={i} src={HOTH_DIE_FACE_IMG[f]} alt={f} />
        ))}
      </div>
      <p>
        {roll.attackerName} → {roll.targetName}:{' '}
        <strong>
          {roll.eliminated
            ? 'destroyed'
            : [
                plural(roll.hits, 'hit'),
                roll.retreats > 0 ? plural(roll.retreats, 'retreat') : null,
              ]
                .filter(Boolean)
                .join(', ')}
        </strong>
      </p>
    </div>
  );

  const sectionButtons = canAct && phase === 'choose-section' && (
    <div className="hoth-ph-sections">
      {(['left', 'center', 'right'] as const).map((section) => {
        const res = chooseSection(state, section);
        const count = res.ok
          ? res.state.units.filter((u) => res.state.orderedIds.includes(u.id) || canOrderUnit(res.state, u.id))
              .length
          : 0;
        return (
          <button key={section} type="button" disabled={!res.ok} onClick={() => commit(res)}>
            <strong>{section}</strong>
            <span>{plural(count, 'unit')}</span>
          </button>
        );
      })}
    </div>
  );

  const body =
    phase === 'over' ? (
      <div className="hoth-ph-over">
        <strong>{state.winner !== null ? `${state.players[state.winner].name} wins` : 'Battle over'}</strong>
        <p>{state.winReason}</p>
        {rollCard}
      </div>
    ) : covered ? (
      <div className="hoth-ph-covered">
        {Array.from({ length: Math.min(6, acting.hand.length) }, (_, i) => (
          <img key={i} src={HOTH_DELUXE_ASSETS.commandCardBack} alt="" />
        ))}
        <p>{plural(acting.hand.length, 'card')} hidden until the phone changes hands.</p>
      </div>
    ) : picksCard ? (
      <>
        {cardRow}
        {(mapShown && info) || cardText || (phase === 'play' && rollCard)}
      </>
    ) : canAct && !mapShown ? (
      <>
        {cardRow}
        {cardText}
        {orderStrip}
      </>
    ) : canAct ? (
      shotPreview || (
        <>
          {orderStrip}
          {sectionButtons}
          {unitChips}
          {targetList}
          {info}
          {phase === 'battle' && !selected && rollCard}
        </>
      )
    ) : (
      <>
        {!mapShown && viewer && cardRow}
        {!mapShown && viewer && cardText}
        {orderStrip}
        {mapShown && info}
        {rollCard}
        <div className="hoth-ph-feed">
          {state.log.slice(-4).map((line, i) => (
            <p key={i}>{logText(line.text)}</p>
          ))}
        </div>
      </>
    );

  /* ---------- Sheets ---------- */
  const handOwner = viewer;
  const sheetTitles: Record<Sheet, string> = {
    overview: 'Battle overview',
    hand: 'Your cards',
    support: 'Support cards (one use each)',
    unit: 'Unit and terrain help',
  };

  const readRow = (side: Side, uid: string, action?: React.ReactNode, note?: string) => (
    <div key={uid} className="hoth-ph-row">
      <button
        type="button"
        className="hoth-ph-row-art"
        aria-label={`Enlarge ${cardLabel(uid).name}`}
        onClick={() => onZoomCard(side, uid)}
      >
        <img src={getHothCardImage(side, cardDef(uid).id)} alt="" />
      </button>
      <div>
        <strong>{cardLabel(uid).name}</strong>
        <p>{cardLabel(uid).text}</p>
        {note && <p className="hoth-ph-note">{note}</p>}
      </div>
      {action}
    </div>
  );

  const sheetBody =
    sheet === 'overview' ? (
      <>
        <div className="hoth-ph-brief">
          <strong>
            {state.scenarioName} · Turn {state.turn}
          </strong>
          <p>{state.briefing}</p>
          <button type="button" className="hoth-ph-btn" onClick={() => onRules('summary')}>
            Rules and charts
          </button>
        </div>
        <div className="hoth-ph-forces">
          {state.players.map((p) => {
            const units = state.units.filter((u) => u.side === p.side && u.figures > 0);
            return (
              <div key={p.id} className={`is-${p.side}`}>
                <strong>{p.name}</strong>
                <p>
                  {medalText(p)}
                </p>
                <p>
                  Hand {p.hand.length} · Deck {p.deck.length} · Discard {p.discard.length}
                </p>
                <p>
                  {plural(units.length, 'unit')}, {plural(units.reduce((n, u) => n + u.figures, 0), 'figure')}
                </p>
                <p>
                  {leaderName(p.leader)} · {plural(p.campaign.length, 'support card')} left
                </p>
              </div>
            );
          })}
        </div>
        <h3>Battle log</h3>
        {[...state.log].reverse().map((line, i) => (
          <p key={i} className="hoth-ph-log">
            {logText(line.text)}
          </p>
        ))}
      </>
    ) : sheet === 'hand' && handOwner ? (
      <>
        <h3>Hand ({handOwner.hand.length})</h3>
        {handOwner.hand.map((uid) => readRow(handOwner.side, uid))}
        <h3>
          Discard pile ({handOwner.discard.length}) · Deck {handOwner.deck.length}
        </h3>
        {[...handOwner.discard].reverse().map((uid) => readRow(handOwner.side, uid))}
      </>
    ) : sheet === 'support' && viewer ? (
      <>
        {supportCards.length === 0 && <p className="hoth-ph-quiet">No support cards left.</p>}
        {supportCards.map((uid) => {
          const ok = supportUsable && campaignReady(uid);
          return readRow(
            viewer.side,
            uid,
            <button
              type="button"
              className="hoth-ph-btn is-primary"
              disabled={!ok}
              onClick={() => {
                commit(playCampaign(state, uid));
                setSheet(null);
              }}
            >
              Play
            </button>,
            ok ? undefined : `${supportTiming(uid)}.`
          );
        })}
      </>
    ) : sheet === 'unit' ? (
      <HothHelpCard
        state={state}
        unit={previewKind ? null : infoUnit}
        structure={previewKind ? null : infoStructure}
        terrain={previewKind ? null : infoTerrain}
        hexCoords={previewKind ? null : infoCoords}
        previewKind={previewKind}
        isPinned={false}
        onSelectPreviewKind={setPreviewKind}
        onClearPin={() => setSheet(null)}
        onOpenCharts={onRules}
      />
    ) : null;

  return (
    <div
      className={`hoth-ph${handheld ? ' is-handheld' : ''}${mapShown ? ' has-map' : ''}`}
      style={{ '--hoth-ph-ratio': crop.height / crop.width } as React.CSSProperties}
    >
      <div ref={stageRef} className="hoth-ph-map">
        {size.w > 0 && (
          <PanZoomStage
            ref={mapRef}
            contentWidth={board.width}
            contentHeight={board.height}
            bounds={bounds}
            focusRect={focusRect}
            maxScale={Math.max(2, fit * 2.4)}
          >
            <HothBoard
              state={state}
              selectedId={canAct ? selectedId : null}
              hoveredHexKey={null}
              inspectedHexKey={infoKey}
              onHoverHex={() => {}}
              onHex={tapHex}
              phone={{
                scale: fit,
                previewIds: preview?.ids ?? (state.aim ? new Set(aimIds) : NO_IDS),
                rushedKeys,
                pickedKey: pick
                  ? hexKey(pick.col, pick.row)
                  : state.breakthrough
                  ? hexKey(state.breakthrough.col, state.breakthrough.row)
                  : null,
              }}
              {...boardFx}
            />
          </PanZoomStage>
        )}
      </div>

      <header className="hoth-ph-status">
        {state.players.map((p) => {
          const mine = viewer?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              className={`hoth-ph-chip is-${p.side}${p.id === acting.id && phase !== 'over' ? ' is-turn' : ''}`}
              aria-label={`${p.name}: ${medalText(p)}, ${plural(p.hand.length, 'card')} in hand. ${
                mine ? 'Open your cards' : 'Open the battle overview'
              }`}
              onClick={() => setSheet(mine ? 'hand' : 'overview')}
            >
              <img src={HOTH_EMBLEM_IMG[p.side]} alt="" />
              <span>
                <small>{mine ? 'You' : p.name.replace(/^(Rebel|Galactic) /, '')}</small>
                <b>
                  <img src={HOTH_MEDAL_IMG} alt="" />
                  {p.medals}
                  {p.medalGoal < 99 && `/${p.medalGoal}`}
                  <img src={HOTH_DELUXE_ASSETS.commandCardBack} alt="" className="is-card" />
                  {p.hand.length}
                </b>
              </span>
            </button>
          );
        })}
        {menu}
      </header>

      <section className="hoth-ph-panel">
        <div className="hoth-ph-prompt">
          <button type="button" className="hoth-ph-say" onClick={() => setSheet('overview')}>
            <small>
              {[`Turn ${state.turn}`, step, ...counters].join(' · ')}
              <u>Log</u>
            </small>
            <span role="status">
              {errorMsg && <b>{errorMsg} </b>}
              {prompt}
            </span>
          </button>
          {mapShown && (
            <button
              type="button"
              className="hoth-ph-icon"
              aria-label={zoomedIn ? 'Show the whole map' : 'Zoom the map in'}
              onClick={() => {
                if (zoomedIn) mapRef.current?.reset();
                else mapRef.current?.zoomBy(1.6);
                setZoomedIn(!zoomedIn);
              }}
            >
              {zoomedIn ? <Maximize2 size={16} /> : <ZoomIn size={17} />}
            </button>
          )}
          {handheld && (
            <button type="button" className="hoth-ph-mapkey" onClick={() => setMapChoice(!mapShown)}>
              {mapShown ? <Layers size={16} /> : <MapIcon size={16} />}
              {mapShown ? 'Cards' : 'Map'}
            </button>
          )}
        </div>

        <div className="hoth-ph-body">{body}</div>

        {extras.length > 0 && (
          <div className="hoth-ph-extras">
            {extras.map((a) => (
              <button key={a.label} type="button" className="hoth-ph-btn" onClick={a.run}>
                {a.label}
              </button>
            ))}
          </div>
        )}

        <div className="hoth-ph-actions">
          {canUndo && (
            <button type="button" className="hoth-ph-icon" aria-label="Undo" onClick={onUndo}>
              <Undo2 size={18} />
            </button>
          )}
          {viewer && supportCards.length > 0 && phase !== 'over' && (
            <button
              type="button"
              className={`hoth-ph-icon${supportReady > 0 ? ' is-lit' : ''}`}
              aria-label={`Support cards: ${supportCards.length} left, ${supportReady} ready`}
              onClick={() => setSheet('support')}
            >
              <Sparkles size={15} />
              {supportCards.length}
            </button>
          )}
          {cancel && (
            <button type="button" className="hoth-ph-btn" onClick={cancel.run}>
              {cancel.label}
            </button>
          )}
          {primary ? (
            <button
              type="button"
              className="hoth-ph-btn is-primary"
              disabled={primary.disabled}
              onClick={primary.run}
            >
              {primary.label}
            </button>
          ) : (
            <button type="button" className="hoth-ph-btn" onClick={() => setSheet(viewer ? 'hand' : 'overview')}>
              {!viewer
                ? 'Battle overview'
                : handheld && !mapShown
                ? 'Hand and discard pile'
                : `See your hand (${viewer.hand.length})`}
            </button>
          )}
        </div>
      </section>

      {sheet && (
        <div className="hoth-ph-sheet" role="dialog" aria-modal="true" aria-label={sheetTitles[sheet]}>
          <div className="hoth-ph-sheet-head">
            <strong>{sheetTitles[sheet]}</strong>
            <button
              type="button"
              className="hoth-ph-icon"
              aria-label={`Close ${sheetTitles[sheet].toLowerCase()}`}
              onClick={() => setSheet(null)}
            >
              <X size={18} />
            </button>
          </div>
          <div className="hoth-ph-sheet-body">{sheetBody}</div>
        </div>
      )}
    </div>
  );
};
