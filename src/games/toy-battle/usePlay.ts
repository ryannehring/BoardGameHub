import { useMemo, useState } from 'react';
import { applyBaseChoice, describeBaseChoice, finalScore, pendingBaseIds, trickOf } from './baseChoices';
import { TROOP_DEFS } from './data';
import { drawCount } from './story';
import { canPlayerDraw, counted, drawTwoTroops, getValidTargetBaseIds, resolveCemeteryRevive, rivalOf, skipPendingToyAction, troopLabel } from './toyBattleEngine';
import type { ToyBattleState, ToyPendingAction, TroopTile } from './types';

/** Something picked on this screen. It is over as soon as `step` changes. */
export function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** What a player reads before they do something, and the button that does it. */
export interface Ask {
  tile?: TroopTile;
  question: string;
  lines: string[];
  /** Null while something still has to be picked. */
  action: string | null;
}

export interface Play {
  canAct: boolean;
  /** Troops from the hand can be placed now. */
  placing: boolean;
  /** A lost troop can be taken back now. */
  reviving: boolean;
  /** 0 when drawing is not possible. */
  draws: number;
  tile: TroopTile | null;
  lost: TroopTile | null;
  /** The bases that answer the open choice. */
  targets: ReadonlySet<string>;
  baseId: string | null;
  ask: Ask | null;
  pickTile: (id: string | null) => void;
  pickLost: (id: string | null) => void;
  pickBase: (id: string | null) => void;
  /** Asks before something that needs no base. */
  arm: (what: 'draw' | 'skip') => void;
  /** Does what `ask` says. */
  confirm: () => void;
  cancel: () => void;
  placeOn: (baseId: string) => void;
  draw: () => void;
}

const SKIPPING: Record<ToyPendingAction['type'], string> = {
  jumbo_discard: 'Jumbo knocks nobody out this time',
  capn_extra_deploy: 'You place no second troop this turn',
  castle_retreat: 'All your troops stay on the board',
  cemetery_revive: 'Your lost troops stay lost',
  volcano_erupt_pick_enemy: 'Nobody is pushed away',
  volcano_erupt_pick_dest: 'Nobody is pushed away',
};

/** One player’s side of the table: what can be done now, and what has been picked so far. */
export function usePlay(
  state: ToyBattleState,
  seat: 0 | 1 | null,
  canAct: boolean,
  act: (move: (now: ToyBattleState) => ToyBattleState) => void
): Play {
  const { pending, events } = state;
  const me = seat === null ? null : state.players[seat];
  const step = [events?.[events.length - 1]?.id ?? 0, state.turn, state.currentPlayerIndex, pending?.type, seat].join();
  const [tileId, pickTile] = useChoice<string | null>(step, null);
  const [lostId, pickLost] = useChoice<string | null>(step, null);
  const [armed, setArmed] = useChoice<'draw' | 'skip' | null>(`${step} ${tileId}`, null);
  const [pickedBase, pickBase] = useChoice<string | null>(`${step} ${tileId}`, null);

  const placing = canAct && (!pending || pending.type === 'capn_extra_deploy');
  const reviving = canAct && pending?.type === 'cemetery_revive';
  const draws = canAct && !pending && seat !== null && canPlayerDraw(state, seat) ? drawCount(state, seat) : 0;
  const tile = (placing && me?.rack.find((t) => t.id === tileId)) || null;
  const lost = (reviving && me?.discard.find((t) => t.id === lostId)) || null;
  const targets = useMemo(
    () => new Set(!canAct || seat === null ? [] : tile ? getValidTargetBaseIds(state, seat, tile) : pendingBaseIds(pending)),
    [state, seat, canAct, tile, pending]
  );
  const baseId = pickedBase && targets.has(pickedBase) ? pickedBase : null;

  const ask: Ask | null = useMemo(() => {
    if (!canAct || !me) return null;
    if (baseId) return { ...describeBaseChoice(state, tile?.id ?? null, baseId), tile: tile ?? undefined };
    if (lost) return { tile: lost, question: `Take ${TROOP_DEFS[lost.kind].name} back into your hand?`, lines: [trickOf(lost.kind)], action: `Take ${troopLabel(lost)} back` };
    if (armed === 'skip' && pending) return { question: 'Skip this?', lines: [SKIPPING[pending.type], finalScore(skipPendingToyAction(state), seat!)].filter((line) => line !== null), action: 'Skip it' };
    if (armed === 'draw' && draws > 0) {
      const why = draws === 2 ? [] : [me.reserve.length === 1 ? 'It is the last one in your bag' : 'You can hold 8 troops'];
      return { question: `Draw ${counted(draws, 'troop')} from your bag?`, lines: [...why, finalScore(drawTwoTroops(state), seat!) ?? `Then it is ${state.players[rivalOf(seat!)].name}’s turn`], action: `Draw ${draws}` };
    }
    if (tile) return { tile, question: `Put ${TROOP_DEFS[tile.kind].name} on a marked base.`, lines: [trickOf(tile.kind)], action: null };
    return null;
  }, [state, seat, me, canAct, baseId, tile, lost, armed, pending, draws]);

  const placeOn = (id: string) => act((now) => applyBaseChoice(now, tile?.id ?? null, id));
  const draw = () => act(drawTwoTroops);
  return {
    canAct, placing, reviving, draws, tile, lost, targets, baseId, ask, pickTile, pickLost, pickBase, arm: setArmed, placeOn, draw,
    confirm: () => {
      if (baseId) placeOn(baseId);
      else if (lost) act((now) => resolveCemeteryRevive(now, lost.id));
      else if (armed === 'skip') act(skipPendingToyAction);
      else if (armed === 'draw') draw();
    },
    cancel: () => {
      if (baseId) pickBase(null);
      else if (armed) setArmed(null);
      else if (lost) pickLost(null);
      else pickTile(null);
    },
  };
}
