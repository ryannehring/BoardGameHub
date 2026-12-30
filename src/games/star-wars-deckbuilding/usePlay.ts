import { useEffect, useState } from 'react';
import type { CardAction } from './Cards';
import { getBaseDef, getCardDef } from './data';
import {
  activateBaseAbility, activateCardAbility, attackGalaxyCard, attackNeeded, attackOpponent, canAttackGalaxyCard, canTargetGalaxyCardAffiliation,
  getBaseAbilityAvailability, getCardAbilityAvailability, getEffectiveCardAttack, getEffectivePurchaseCost, getOpponent, getPlayer, getReadyUnitAttack, getShipHp,
  playCard, purchaseGalaxyCard, purchaseOuterRimPilot, resourcesWord, rewardWords, shieldLeft,
} from './engine';
import { attackGalaxyShip, canPayOffNeutral, getRowShipAttack, payOffNeutral } from './expansionEngine';
import { canSeatBuyAffiliation, isEnemyAffiliation } from './factions';
import type { BaseDef, CardDef, CardInstance, Faction, StarWarsDeckState } from './types';

export type Act = (move: (now: StarWarsDeckState) => StarWarsDeckState, undo?: boolean) => void;

/** Something that can be read: a card, maybe one that lies on the table, or a base. */
export type Readable = { kind: 'card'; def: CardDef; instance?: CardInstance } | { kind: 'base'; def: BaseDef };

interface PlayOptions {
  /** Who plays on this device now. */
  seat: Faction | null;
  /** The side that is drawn at the bottom. */
  near: Faction;
  /** False while something else has to be seen first. */
  canAct: boolean;
  act: Act;
}

/**
 * What this player can do with each card now, as buttons, and the attackers they have picked by hand. The table
 * and the reading view take their buttons from here, so both always say the same.
 */
export function usePlay(state: StarWarsDeckState, { seat, near, canAct, act }: PlayOptions) {
  const [chosen, setPicked] = useState<readonly string[]>([]);
  const standIn = seat !== null && Boolean(getPlayer(state, seat).standIn);
  const aiSeat = seat !== null && getPlayer(state, seat).isAI;
  const mine = seat !== null && state.activeFaction === seat && !state.winner && !aiSeat;
  const me = getPlayer(state, near);
  const them = getOpponent(state, near);
  const attackers = mine ? [...me.inPlay, ...me.capitalShips].filter((c) => !c.attacked) : [];
  const picked = chosen.filter((uid) => attackers.some((c) => c.uid === uid));
  useEffect(() => setPicked([]), [state.turn, state.seed]);

  const wait = seat === null ? 'You are watching' : state.winner ? 'The match is over' : standIn ? 'The computer plays for you' : aiSeat ? 'The computer plays this seat' : !mine ? 'Wait for your turn' : state.prompt ? 'Answer the question first' : canAct ? null : 'One moment';
  const attackOn = (row: boolean): number =>
    !mine ? 0
      : picked.length === 0 ? getReadyUnitAttack(state, row)
      : attackers.filter((c) => picked.includes(c.uid)).reduce((sum, c) => sum + getEffectiveCardAttack(state, c, row), state.turnPool.bonusAttack);
  const using = picked.length > 0 ? [...picked] : undefined;
  const attack = attackOn(false);
  const rowAttack = attackOn(true);
  const have = (n: number) => `${using ? 'the chosen cards have' : 'you have'} ${n}`;
  const hit = (move: (now: StarWarsDeckState) => StarWarsDeckState) => () => { act(move, false); setPicked([]); };

  const forRow = (card: CardInstance): CardAction[] => {
    const def = getCardDef(card.defId);
    const cost = mine ? getEffectivePurchaseCost(state, card.defId) : def.cost;
    const { resources } = state.turnPool;
    const needs = def.targetValue ?? def.cost;
    const prey = mine ? canTargetGalaxyCardAffiliation(state, def) : def.type !== 'capital-ship' && isEnemyAffiliation(state, near, def.affiliation);
    return [
      ...(canSeatBuyAffiliation(state, near, def.affiliation) ? [{
        id: 'buy', tone: 'buy' as const, label: `Buy for ${cost}`, long: `Buy for ${resourcesWord(cost)}`,
        off: wait ?? (resources >= cost ? null : `It costs ${cost}, you have ${resources}`), run: () => act((now) => purchaseGalaxyCard(now, card.uid), false),
      }] : []),
      ...(prey ? [{
        id: 'attack', tone: 'attack' as const, label: `Attack: ${needs}`, long: `Attack with ${needs}${def.reward ? `: ${rewardWords(def.reward)}` : ''}`,
        off: wait ?? (canAttackGalaxyCard(state, card.uid, using) ? null : `It takes ${needs} attack, ${have(rowAttack)}`), run: hit((now) => attackGalaxyCard(now, card.uid, using)),
      }] : []),
    ];
  };

  /** Rare ones of the Clone Wars and the Mandalorians. */
  const alsoForRow = (card: CardInstance): CardAction[] => {
    const ship = mine ? getRowShipAttack(state, card.uid) : null;
    return [
      ...(ship ? [{
        id: 'ship', tone: 'attack' as const, label: `${ship.mode === 'trask' ? 'Attack' : 'Hijack'}: ${ship.hp}`,
        off: wait ?? (ship.canAttack ? null : ship.reason), run: hit((now) => attackGalaxyShip(now, card.uid)),
      }] : []),
      ...(mine && canPayOffNeutral(state, card.uid) ? [{
        id: 'clear', tone: 'ability' as const, label: `Clear for ${getCardDef(card.defId).cost}`, long: `Pay ${resourcesWord(getCardDef(card.defId).cost)} to throw it out of the row`,
        off: wait, run: () => act((now) => payOffNeutral(now, card.uid), false),
      }] : []),
    ];
  };

  const forPilot = (): CardAction[] => {
    const top = state.outerRimPilots[state.outerRimPilots.length - 1];
    if (!top) return [];
    const cost = mine ? getEffectivePurchaseCost(state, top.defId) : getCardDef(top.defId).cost;
    const { resources } = state.turnPool;
    return [{
      id: 'buy', tone: 'buy', label: `Buy for ${cost}`, long: `Buy for ${resourcesWord(cost)}`,
      off: wait ?? (resources >= cost ? null : `It costs ${cost}, you have ${resources}`), run: () => act((now) => purchaseOuterRimPilot(now, top.uid)),
    }];
  };

  const strike = (left: number, shield: number, what: string): Pick<CardAction, 'label' | 'long' | 'off'> => {
    if (attack === 0) return { label: `Attack ${what}`, off: wait ?? 'You have no attack now' };
    if (attack >= left + shield) return { label: `Destroy ${what}: ${using ? attack : left + shield} attack`, off: wait };
    const dealt = Math.max(0, attack - shield);
    if (dealt === 0) return { label: `Attack: the shield stops ${attack}`, off: wait };
    return { label: `Attack for ${dealt}: ${left - dealt} left`, long: shield > 0 ? `Attack for ${attack}: the shield stops ${shield}, ${left - dealt} left` : undefined, off: wait };
  };
  const forEnemyShip = (ship: CardInstance): CardAction[] => [
    { id: 'attack', tone: 'attack', ...strike(getShipHp(state, them.faction, ship) - ship.damage, 0, 'it'), run: hit((now) => attackOpponent(now, using, ship.uid)) },
  ];
  const forEnemyBase = (): CardAction | null => {
    if (!them.activeBase) return null;
    const run = hit((now) => attackOpponent(now, using));
    if (them.capitalShips.length > 0) return { id: 'attack', tone: 'attack', label: them.capitalShips.length === 1 ? 'A ship guards it' : 'Ships guard it', off: wait ?? 'Destroy the ships first', run };
    const shield = mine ? shieldLeft(state, them.activeBase.defId) : 0;
    return { id: 'attack', tone: 'attack', ...strike(mine ? attackNeeded(state) - shield : 1, shield, 'the base'), run };
  };

  const forOwn = (card: CardInstance): CardAction[] => {
    const can = mine ? getCardAbilityAvailability(state, card) : null;
    if (!can?.hasAbility) return [];
    return [{ id: 'ability', tone: 'ability', label: can.label, off: can.canUse ? wait : can.reason ?? wait ?? 'Not now', run: () => act((now) => activateCardAbility(now, card.uid)) }];
  };
  const forOwnBase = (): CardAction | null => {
    const can = mine ? getBaseAbilityAvailability(state) : null;
    if (!can?.hasAbility) return null;
    return { id: 'ability', tone: 'ability', label: can.label, off: can.canUse ? wait : can.reason ?? wait ?? 'Not now', run: () => act(activateBaseAbility) };
  };
  const forHand = (card: CardInstance): CardAction[] => [{ id: 'play', tone: 'play', label: 'Play it', off: wait, run: () => act((now) => playCard(now, card.uid)) }];

  /** The buttons in the reading view. A card that has left the table in the meantime has none. */
  const forReading = (what: Readable): CardAction[] => {
    if (seat === null) return [];
    if (what.kind === 'base') {
      const action = what.def.id === them.activeBase?.defId ? forEnemyBase() : what.def.id === me.activeBase?.defId ? forOwnBase() : null;
      return action ? [action] : [];
    }
    const uid = what.instance?.uid;
    if (!uid) return [];
    const has = (cards: readonly CardInstance[]) => cards.find((c) => c.uid === uid);
    const inRow = has(state.galaxyRow);
    const own = has(me.inPlay) ?? has(me.capitalShips);
    const inHand = has(me.hand);
    const ship = has(them.capitalShips);
    return inRow ? [...forRow(inRow), ...alsoForRow(inRow)] : has(state.outerRimPilots) ? forPilot() : inHand ? forHand(inHand) : own ? forOwn(own) : ship ? forEnemyShip(ship) : [];
  };

  return {
    mine, wait, attack, rowAttack, picked,
    canPick: (card: CardInstance) => wait === null && !card.attacked && getEffectiveCardAttack(state, card, true) > 0,
    pick: (uid: string) => setPicked(picked.includes(uid) ? picked.filter((p) => p !== uid) : [...picked, uid]),
    clearPicked: () => setPicked([]),
    forRow, alsoForRow, forPilot, forEnemyShip, forEnemyBase, forOwn, forOwnBase, forReading,
  };
}

export type Play = ReturnType<typeof usePlay>;
