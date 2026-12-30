import { EVENT_CARD_BY_ID } from './cardsData';
import { COMBAT, armyIn, combatChoice, combatProblem, retreats } from './combatCards';
import { COMPANIONS, INITIAL_RESERVES, NATION_META, REGIONS, REGION_BY_ID } from './mapData';
import {
  TABLE, activateNation, addLog, advanceActionTurn, advanceNationStep, capital, characterName, cloneWotr, count, describeArmy, drawCard,
  dropAboveTen, eliteCount, emptyStack, enterRegion, fall, fullLeadership, getArmyCombatStrength, getArmyUnitCount, leaderCount, mergeInto,
  nazgulLeadership, noteWhere, onTable, otherSide, placeName, rollDice, storyOf, tellStory, tidyRegion, wipeOut,
} from './wotrCore';
import type {
  ArmyStack, BattleRecord, BattleRollSummary, BattleState, CombatKey, CompanionId, ExtraRoll, FpNationId, MinionId, NationId, Side, UnitGroup, WotrState,
} from './types';

/* Battles: who fights, the cards, the dice, the losses, and who stands there afterwards. */

const copy = (army: ArmyStack): ArmyStack => structuredClone(army);

// ---- Losses ----

const allRegulars = (nation: NationId): number =>
  INITIAL_RESERVES[nation].regular + REGIONS.reduce((n, r) => n + (r.startingArmy?.nation === nation ? r.startingArmy.regular : 0), 0);

/** The Regular that takes the place of an Elite: from the losses first, then from the reserve. Without one the Elite is lost. */
function takeSpareRegular(state: WotrState, nation: NationId): boolean {
  const reserve = state.reserves[nation];
  if (NATION_META[nation].side === 'fp') {
    const onMap = Object.values(state.regions).reduce((n, reg) =>
      n + [reg.army, reg.besiegedArmy].reduce((m, a) => m + (a?.units.find((u) => u.nation === nation)?.regular ?? 0), 0), 0);
    if (onMap + reserve.regular < allRegulars(nation)) return true;
  }
  if (reserve.regular <= 0) return false;
  reserve.regular -= 1;
  return true;
}

function stepDown(state: WotrState, group: UnitGroup): void {
  group.elite -= 1;
  // Units of the Free Peoples that are lost never come back. Those of the Shadow do.
  if (NATION_META[group.nation].side === 'shadow') state.reserves[group.nation].elite += 1;
  if (takeSpareRegular(state, group.nation)) group.regular += 1;
}

/**
 * One hit removes a Regular or turns an Elite into a Regular. The app chooses so that an army keeps as many dice
 * as it can: up to 5 units, an Elite steps down first. Returns how many units were lost.
 */
export function applyHitsToArmy(state: WotrState, army: ArmyStack, hits: number): number {
  const before = getArmyUnitCount(army);
  for (let left = hits; left > 0 && getArmyUnitCount(army) > 0; left--) {
    const regular = army.units.find((u) => u.regular > 0);
    const elite = army.units.find((u) => u.elite > 0);
    if (elite && (!regular || getArmyUnitCount(army) <= 5)) stepDown(state, elite);
    else {
      regular!.regular -= 1;
      if (army.side === 'shadow') state.reserves[regular!.nation].regular += 1;
    }
  }
  return before - getArmyUnitCount(army);
}

// ---- The attack ----

export interface AttackOptions {
  /** Part of the attacking army that does not fight and stays where it is. */
  rearguard?: ArmyStack | null;
  freeRounds?: number;
  noFpCard?: boolean;
  fewerShadowDice?: number;
  noWayBack?: boolean;
}

/** `from` and `target` are the same for a siege: the besiegers storm the walls, or the besieged break out. */
export function startBattle(state: WotrState, side: Side, from: string, target: string, options: AttackOptions = {}): void {
  const sortie = from === target && state.regions[from]!.besiegedArmy?.side === side;
  const def = REGION_BY_ID[target]!;
  const battle: BattleState = {
    attackerSide: side, fromRegionId: from, targetRegionId: target, round: 1, isSiege: from === target && !sortie, sortie,
    fortifiedFirstRound: from !== target && (def.settlement === 'fortification' || (def.settlement === 'city' && state.regions[target]!.control !== side)),
    step: 'choose_cards', fpCardId: null, shadowCardId: null, lastRollSummary: null, ...options,
  };
  state.battle = battle;
  state.phase = 'combat';
  const attacker = armyIn(state, battle, side)!;
  const defender = armyIn(state, battle, otherSide(side))!;
  const fp = side === 'fp' ? attacker : defender;
  const shadow = side === 'fp' ? defender : attacker;
  battle.whiteRider = fp.companions.includes('gandalf_white') && nazgulLeadership(shadow) > 1;
  recordOf(state);
  addLog(state, side, 'military', sortie ? `{${side}} [break|breaks] out of ${placeName(from)}: ${describeArmy(attacker)} attack ${describeArmy(defender)}.`
    : battle.isSiege ? `{${side}} [storm|storms] the walls of ${placeName(target)}: ${describeArmy(attacker)} against ${describeArmy(defender)}.`
    : `{${side}} [attack|attacks] ${placeName(target)} from ${placeName(from)}: ${describeArmy(attacker)} against ${describeArmy(defender)}.`);
  for (const { nation } of defender.units) {
    activateNation(state, nation, 'attack', target);
    advanceNationStep(state, nation, 1, 'attack');
  }
  // Behind the walls or in the open: the defenders of a stronghold choose before the first round.
  if (retreats(state, battle).some((r) => r.id === 'walls')) battle.step = 'defender_choice';
  else askForCards(state);
}

/** What every screen tells about this battle. A match from before there were records gets one here. */
function recordOf(state: WotrState): BattleRecord {
  const b = state.battle!;
  const told = b.storyId === undefined ? undefined : storyOf(state, 'battle', b.storyId);
  if (told) return told.battle;
  const army = (side: Side) => copy(armyIn(state, b, side) ?? emptyStack(side));
  b.storyId = tellStory(state, {
    kind: 'battle',
    battle: {
      attackerSide: b.attackerSide, fromRegionId: b.fromRegionId, targetRegionId: b.targetRegionId, isSiege: b.isSiege,
      attacker: army(b.attackerSide), defender: army(otherSide(b.attackerSide)), rounds: [], outcome: 'ongoing',
    },
  });
  return storyOf(state, 'battle', b.storyId)!.battle;
}

/** Whoever has no card for this battle does not have to say so. */
function askForCards(state: WotrState): void {
  const b = state.battle!;
  b.step = 'choose_cards';
  b.fpCardChoice = b.shadowCardChoice = undefined;
  b.fpCardId = canUseCards(state, 'fp') ? null : 'none';
  b.shadowCardId = canUseCards(state, 'shadow') ? null : 'none';
  if (b.fpCardId && b.shadowCardId) resolveRound(state);
}

/** The Free Peoples cannot always use cards: a card of the Shadow can forbid it. */
export function cardsForbidden(state: WotrState, side: Side): string | null {
  const b = state.battle;
  if (!b || side !== 'fp') return null;
  if (b.targetRegionId === 'minas_tirith' && onTable(state, 'shadow', TABLE.denethor)) return 'Denethor’s Folly: no cards for you in Minas Tirith.';
  if (b.noFpCard && b.round === 1 && !armyIn(state, b, 'fp')?.companions.length) return 'No card for you in the first round: there is no companion in your army.';
  return null;
}

/** Cards that a side can choose from in a battle: its hand, and the Balrog also from the table. */
export function combatHand(state: WotrState, side: Side): string[] {
  const { hand, tableCards } = state.players[side];
  return [...hand, ...tableCards.filter((id) => id === TABLE.balrog && !combatProblem(state, side, EVENT_CARD_BY_ID[id]!.combat))];
}

const canUseCards = (state: WotrState, side: Side): boolean => combatHand(state, side).length > 0 && !cardsForbidden(state, side);

export function submitCombatCard(state: WotrState, side: Side, cardId: string | 'none', choice?: string): WotrState {
  const b = state.battle;
  if (state.phase !== 'combat' || b?.step !== 'choose_cards' || (side === 'fp' ? b.fpCardId : b.shadowCardId) !== null) return state;
  if (cardId !== 'none') {
    const card = EVENT_CARD_BY_ID[cardId];
    if (!card || !combatHand(state, side).includes(cardId) || combatProblem(state, side, card.combat)) return state;
    const asked = combatChoice(state, side, card.combat);
    if (asked && !asked.options.some((o) => o.id === choice)) return state;
  }
  const next = cloneWotr(state);
  const nb = next.battle!;
  if (side === 'fp') Object.assign(nb, { fpCardId: cardId, fpCardChoice: choice });
  else Object.assign(nb, { shadowCardId: cardId, shadowCardChoice: choice });
  if (nb.fpCardId && nb.shadowCardId) resolveRound(next);
  return next;
}

/** What the defenders can answer now, with their way out. */
export function defenceOptions(state: WotrState): { id: string; label: string; note?: string; regionId?: string }[] {
  const b = state.battle;
  if (!b || (b.step !== 'defender_choice' && b.step !== 'retreat_choice')) return [];
  const away = retreats(state, b);
  // Before the first round there is only the choice between the walls and the open field.
  return b.step === 'defender_choice'
    ? [{ id: 'field', label: 'Fight in the open', note: 'Both sides hit with a 5 or a 6.' }, ...away.filter((r) => r.id === 'walls')]
    : [{ id: 'field', label: 'Stand and fight' }, ...away];
}

export function chooseDefence(state: WotrState, answer: string): WotrState {
  if (!defenceOptions(state).some((o) => o.id === answer)) return state;
  const next = cloneWotr(state);
  if (answer === 'field') askForCards(next);
  else withdraw(next, answer);
  return next;
}

/** A siege goes on for another round only if an Elite becomes a Regular, unless a card says otherwise. */
export const pressCosts = (state: WotrState): 'nothing' | 'elite' | 'impossible' => {
  const b = state.battle!;
  if (!b.isSiege || (b.freeRounds ?? 0) > 0) return 'nothing';
  return eliteCount(armyIn(state, b, b.attackerSide)) > 0 ? 'elite' : 'impossible';
};

export function continueOrEndBattle(state: WotrState, decision: 'press' | 'cease'): WotrState {
  const b = state.battle;
  if (state.phase !== 'combat' || b?.step !== 'await_continue_or_retreat') return state;
  if (decision === 'cease' && b.noWayBack) return state;
  const next = cloneWotr(state);
  const nb = next.battle!;
  const side = nb.attackerSide;
  if (decision === 'cease') {
    endBattle(next, 'ceased', `{${side}} [stop|stops] the attack on ${placeName(nb.targetRegionId)}.`);
    return next;
  }
  const costs = pressCosts(next);
  if (costs === 'impossible') return state;
  if (costs === 'elite') {
    const group = armyIn(next, nb, side)!.units.find((u) => u.elite > 0)!;
    stepDown(next, group);
    addLog(next, side, 'military', `{${side}} [give|gives] up an Elite to storm on.`);
  } else if (nb.isSiege) nb.freeRounds! -= 1;
  nb.round += 1;
  if (retreats(next, nb).length > 0) nb.step = 'retreat_choice';
  else askForCards(next);
  return next;
}

// ---- One round ----

interface Role {
  side: Side;
  army: ArmyStack;
  key: CombatKey | null;
  choice?: string;
  initiative: number;
  /** What a die has to show, before cards help. */
  base: number;
  plus: number;
  plusAgain: number;
  most: number;
  fewer: number;
  /** Leadership that is given up or taken away in this round. */
  lost: number;
  silent: CompanionId[];
  noSecondTry: boolean;
}

/** The one that hurts the Shadow most. */
const minionIn = (army: ArmyStack): MinionId | undefined => (['witch_king', 'mouth_of_sauron', 'saruman'] as const).find((m) => army.minions.includes(m));

/** A 1 always misses, and a 6 always hits. */
const need = (base: number, plus: number): number => Math.max(2, Math.min(6, base - plus));

function resolveRound(state: WotrState): void {
  const b = state.battle!;
  const sideA = b.attackerSide;
  const sideD = otherSide(sideA);
  const notes: string[] = [];
  const extra: ExtraRoll[] = [];
  const saruman = state.minions.saruman.status === 'on_map';

  const role = (side: Side): Role => {
    const id = side === 'fp' ? b.fpCardId : b.shadowCardId;
    const card = id && id !== 'none' ? EVENT_CARD_BY_ID[id] : null;
    const p = state.players[side];
    if (card) {
      p.hand = p.hand.filter((c) => c !== card.id);
      p.tableCards = p.tableCards.filter((c) => c !== card.id);
      p.discard.push(card.id);
    }
    const attacks = side === sideA;
    return {
      side, army: armyIn(state, b, side)!, key: card?.combat ?? null, choice: side === 'fp' ? b.fpCardChoice : b.shadowCardChoice,
      initiative: card?.initiative ?? 9, base: attacks && (b.isSiege || (b.fortifiedFirstRound && b.round === 1)) ? 6 : 5,
      plus: 0, plusAgain: 0, most: 5, fewer: 0, lost: 0, silent: [], noSecondTry: false,
    };
  };
  const a = role(sideA);
  const d = role(sideD);
  const roles = [d, a];
  const fp = sideA === 'fp' ? a : d;
  const shadow = sideA === 'fp' ? d : a;
  const cards = { [sideA]: sideA === 'fp' ? b.fpCardId : b.shadowCardId, [sideD]: sideD === 'fp' ? b.fpCardId : b.shadowCardId } as Record<Side, string | null>;
  const shown = (side: Side) => (cards[side] === 'none' ? null : cards[side]);
  const before = { a: copy(a.army), d: copy(d.army) };
  const say = (text: string) => notes.push(text);
  const plays = (r: Role, key: CombatKey) => r.key === key;
  const other = (r: Role) => (r === a ? d : a);

  if (shown('shadow') && b.round === 1 && shadow.army.minions.includes('witch_king')) {
    const kind = EVENT_CARD_BY_ID[shown('shadow')!]!.deck === 'sh_strategy' ? 'strategy' : 'character';
    if (drawCard(state, 'shadow', kind)) say('The Witch-king: {shadow} [draw|draws] a new card for the one used.');
  }
  if (b.whiteRider) say('Gandalf the White holds the Nazgûl back: they lead nobody here.');

  // Cards that stop other cards. If both do, the defender’s comes first.
  for (const r of roles) {
    if (plays(r, 'daring_defiance') && other(r).key) {
      other(r).key = null;
      say('Daring Defiance: the card of the Shadow does nothing.');
    }
    if (plays(r, 'swarm_of_bats')) {
      if (other(r).key) {
        other(r).key = null;
        say('Swarm of Bats: the card of the Free Peoples does nothing.');
      } else if (!shown('fp')) r.plusAgain += 1;
    }
  }

  if (plays(d, 'scouts')) {
    b.lastRollSummary = null;
    return withdraw(state, d.choice!, 'Scouts: ');
  }

  // Leadership that is given up counts neither for the second try nor for another card.
  const leads = (r: Role): number => {
    if (r.noSecondTry) return 0;
    const silent = r.silent.reduce((n, c) => n + (b.whiteRider && r.side === 'fp' && c === 'gandalf_white' ? 0 : COMPANIONS[c].leadership), 0);
    const rider = !b.whiteRider ? 0 : r.side === 'shadow' ? nazgulLeadership(r.army) : COMPANIONS.gandalf_white.leadership;
    return Math.max(0, Math.min(5, fullLeadership(r.army, saruman) - silent - rider - r.lost));
  };
  const strength = (r: Role) => {
    const captains = r.silent.filter((c) => COMPANIONS[c].captainBonus).length;
    const units = Math.min(5, Math.max(0, getArmyUnitCount(r.army) + r.army.companions.filter((c) => COMPANIONS[c].captainBonus).length - captains));
    return Math.max(units > 0 ? 1 : 0, Math.min(r.most, units) - r.fewer);
  };
  const strike = (r: Role, name: string, n: number, target = r.base) => {
    const dice = rollDice(state, n);
    const hits = dice.filter((x) => x !== 1 && (x === 6 || x >= target)).length;
    extra.push({ side: r.side, name, dice, target, hits });
    applyHitsToArmy(state, other(r).army, hits);
  };

  if (plays(shadow, 'words_of_power')) {
    fp.silent.push(shadow.choice as CompanionId);
    say(`Words of Power: ${characterName(shadow.choice as CompanionId)} does not help in this round.`);
  }
  const active = fp.army.companions.filter((c) => !fp.silent.includes(c));
  if (plays(fp, 'daring_defiance')) fp.lost += active.filter((c) => !(b.whiteRider && c === 'gandalf_white')).reduce((n, c) => n + COMPANIONS[c].leadership, 0);
  // Somebody gives up his leadership, and dice that missed become hits before the second try.
  const lent = plays(fp, 'mighty_attack') ? active : plays(fp, 'anduril') ? active.filter((c) => c === 'strider' || c === 'aragorn') : [];
  const mends = lent.length === 0 ? 0 : plays(fp, 'anduril') && lent.includes('aragorn') ? 2 : 1;
  const lender = lent.filter((c) => !(b.whiteRider && c === 'gandalf_white')).map((c) => COMPANIONS[c].leadership);
  if (lender.length > 0) fp.lost += Math.min(...lender);
  if (plays(shadow, 'cruel_as_death')) shadow.lost += 2;
  if (plays(shadow, 'they_are_terrible')) shadow.lost += 1;
  if (plays(shadow, 'dread_and_despair')) shadow.lost += Number(shadow.choice);

  // Attacks before the normal roll. The losses come at once.
  for (const r of [...roles].sort((x, y) => x.initiative - y.initiative)) {
    if (getArmyUnitCount(r.army) === 0 || getArmyUnitCount(other(r).army) === 0) continue;
    if (plays(r, 'sudden_strike')) strike(r, 'Sudden Strike', leads(r));
    if (plays(r, 'charge')) strike(r, 'Charge', Math.min(5, eliteCount(r.army)));
    if (plays(r, 'durins_bane')) strike(r, 'Durin’s Bane', 3, 4);
  }
  if (plays(shadow, 'relentless_assault')) {
    applyHitsToArmy(state, shadow.army, Number(shadow.choice));
    shadow.plus += Number(shadow.choice);
  }

  if (plays(fp, 'daylight')) shadow.most = 3;
  if (plays(fp, 'huorn_dark')) shadow.most = 2;
  if (plays(fp, 'brave_stand')) shadow.fewer += fp.army.companions.length;
  if (plays(fp, 'advantageous_position')) shadow.plus -= 1;
  if (plays(fp, 'valour') || plays(fp, 'secret_fire')) fp.plus += 1;
  if (plays(fp, 'ents_rage')) fp.plus += 2;
  if (plays(shadow, 'dread_and_despair')) fp.fewer += Number(shadow.choice);
  if (plays(shadow, 'devilry_of_orthanc') || plays(shadow, 'mumakil') || plays(shadow, 'cruel_as_death')) shadow.plus += 1;
  if (plays(shadow, 'they_are_terrible')) shadow.plusAgain += 1;
  for (const r of roles) {
    if (plays(r, 'gift') || plays(r, 'dark_lord')) {
      r.plus += 1;
      r.plusAgain += 1;
    }
  }
  const strife = plays(shadow, 'deadly_strife') ? 2 : plays(shadow, 'desperate_battle') ? 1 : 0;
  for (const r of roles) {
    r.plus += strife;
    r.plusAgain += strife;
  }
  shadow.fewer += b.fewerShadowDice ?? 0;
  if (plays(shadow, 'foul_stench') && nazgulLeadership(shadow.army) >= Math.min(5, fullLeadership(fp.army))) {
    fp.noSecondTry = true;
    say('Foul Stench: no second try for the Free Peoples.');
  }

  /** The first roll and the second try. */
  const roll = (r: Role) => {
    if (getArmyUnitCount(r.army) === 0 || getArmyUnitCount(other(r).army) === 0) return { dice: [], again: [], hits: 0, late: 0, ones: 0, target: need(r.base, r.plus), targetAgain: need(r.base, r.plusAgain) };
    const target = need(r.base, r.plus);
    const targetAgain = need(r.base, r.plusAgain);
    const dice = rollDice(state, strength(r));
    const ones = r === shadow && plays(fp, 'confusion') ? dice.filter((x) => x === 1).length : 0;
    const first = dice.filter((x) => x >= target).length;
    const mended = r === fp ? Math.min(mends, dice.length - first) : 0;
    if (mended > 0) say(`${COMBAT[fp.key!].name}: ${count(mended, 'more hit')}.`);
    const again = rollDice(state, Math.min(dice.length - first - ones - mended, leads(r)));
    const late = again.filter((x) => x >= targetAgain).length;
    return { dice, again, hits: first + mended + late, late, ones, target, targetAgain };
  };
  const ra = roll(a);
  const rd = roll(d);
  const rf = fp === a ? ra : rd;
  const rs = fp === a ? rd : ra;
  let hitsF = rf.hits;
  let hitsS = rs.hits;
  if (rs.ones > 0) {
    hitsF += rs.ones;
    say(`Confusion: ${count(rs.ones, 'hit')} on the own army of the Shadow.`);
  }
  if (plays(fp, 'no_quarter') && hitsF > 0) {
    hitsF += 1;
    say('No Quarter: 1 more hit.');
  }
  if (plays(fp, 'nameless_wood') && hitsF > 0) {
    hitsF += 2;
    say('Nameless Wood: 2 more hits.');
  }
  if (plays(shadow, 'mumakil') && hitsS > hitsF) {
    hitsS += 1;
    say('Mûmakil: 1 more hit.');
  }
  if (plays(fp, 'blade_of_westernesse') && rf.late > 0) {
    const minion = minionIn(shadow.army);
    if (minion) {
      hitsF -= 1;
      fall(state, minion);
      say(`Blade of Westernesse: ${characterName(minion)} falls.`);
    }
  }
  if (plays(fp, 'fateful_strike') && rf.late > 0) {
    const victim: MinionId | 'nazgul' | undefined = (rf.late > 1 ? minionIn(shadow.army) : undefined) ?? (shadow.army.nazgul > 0 ? 'nazgul' : undefined);
    if (victim === 'nazgul') {
      shadow.army.nazgul -= 1;
      state.reserves.sauron.leader += 1;
    } else if (victim) fall(state, victim);
    if (victim) say(`Fateful Strike: ${victim === 'nazgul' ? 'a Nazgûl' : characterName(victim)} falls.`);
  }
  if (plays(fp, 'shield_wall') && hitsS >= 2) {
    hitsS -= 1;
    say('Shield-wall: 1 hit of the Shadow does not count.');
  }
  if (plays(fp, 'heroic_death') && hitsS > 0 && fp.choice) {
    const nation = fp.choice.startsWith('leader:') ? (fp.choice.slice(7) as FpNationId) : null;
    const n = Math.min(hitsS, nation ? 1 : COMPANIONS[fp.choice as CompanionId].level);
    if (nation) fp.army.leaders[nation]! -= 1;
    else fall(state, fp.choice as CompanionId);
    hitsS -= n;
    say(`Heroic Death: ${nation ? 'a Leader' : characterName(fp.choice as CompanionId)} takes ${count(n, 'hit')} away.`);
  }
  if (plays(shadow, 'black_breath') && rs.late > 0) {
    const victim = [...fp.army.companions].filter((c) => COMPANIONS[c].level <= rs.late).sort((x, y) => COMPANIONS[y].level - COMPANIONS[x].level)[0];
    const nation = (Object.keys(fp.army.leaders) as FpNationId[]).find((n) => fp.army.leaders[n]! > 0);
    if (victim) fall(state, victim);
    else if (nation) fp.army.leaders[nation]! -= 1;
    if (victim || nation) say(`Black Breath: ${victim ? characterName(victim) : 'a Leader'} falls.`);
  }

  const hitsA = fp === a ? hitsF : hitsS;
  const hitsD = fp === a ? hitsS : hitsF;
  applyHitsToArmy(state, a.army, hitsD);
  applyHitsToArmy(state, d.army, hitsA);

  // Cards that strike after the losses.
  if (getArmyUnitCount(shadow.army) > 0 && getArmyUnitCount(fp.army) > 0) {
    if (plays(shadow, 'onslaught')) {
      const most = getArmyUnitCount(shadow.army) + eliteCount(shadow.army) - 1;
      const n = Math.min(Number(shadow.choice), most);
      if (n > 0) {
        applyHitsToArmy(state, shadow.army, n);
        strike(shadow, 'Onslaught', n, 4);
      }
    }
    if (plays(shadow, 'great_host') && getArmyUnitCount(shadow.army) >= 2 * getArmyUnitCount(fp.army)) {
      applyHitsToArmy(state, fp.army, 1);
      extra.push({ side: 'shadow', name: 'Great Host', dice: [], target: 0, hits: 1 });
    }
    if (plays(shadow, 'we_come_to_kill') && eliteCount(shadow.army) > 0) strike(shadow, 'We Come to Kill', Math.min(5, eliteCount(shadow.army)));
  }

  const alive = (r: Role) => getArmyUnitCount(r.army) > 0;
  const summary: BattleRollSummary = {
    round: b.round,
    attackerDice: ra.dice, attackerRerolls: ra.again, attackerHits: hitsA, attackerTarget: ra.target, attackerRerollTarget: ra.targetAgain,
    defenderDice: rd.dice, defenderRerolls: rd.again, defenderHits: hitsD, defenderTarget: rd.target, defenderRerollTarget: rd.targetAgain,
    attackerCardId: shown(sideA), defenderCardId: shown(sideD),
    attackerBefore: before.a, defenderBefore: before.d,
    attackerAfter: alive(a) ? copy(a.army) : null, defenderAfter: alive(d) ? copy(d.army) : null,
    attackerCasualties: hitsD, defenderCasualties: hitsA, notes, ...(extra.length > 0 ? { extra } : {}),
  };
  b.lastRollSummary = summary;
  recordOf(state).rounds.push(summary);
  addLog(state, sideA, 'military', `Round ${b.round} of the battle: {${sideA}} [score|scores] ${count(hitsA, 'hit')}, {${sideD}} [score|scores] ${count(hitsD, 'hit')}.`);

  if (alive(a) && alive(d)) {
    b.step = 'await_continue_or_retreat';
    // Nothing is left to decide: a siege takes an Elite for every further round.
    if (pressCosts(state) === 'impossible') endBattle(state, 'ceased', `The walls of ${placeName(b.targetRegionId)} hold.`);
    return;
  }
  if (!alive(a)) wipeOut(state, a.army);
  if (!alive(d)) wipeOut(state, d.army);
  const place = placeName(b.targetRegionId);
  if (!alive(a)) endBattle(state, alive(d) ? 'defender_won' : 'mutual', alive(d) ? `{${sideD}} [hold|holds] ${place}. The attackers are all gone.` : `Nobody is left in ${place}.`);
  else advance(state, 'attacker_won');
}

/** The attackers march in. Saruman never leaves Orthanc. */
function advance(state: WotrState, outcome: BattleRecord['outcome'], lead = ''): void {
  const b = state.battle!;
  const side = b.attackerSide;
  const place = placeName(b.targetRegionId);
  const hadPoints = state[side === 'fp' ? 'fpMilitaryVp' : 'shadowMilitaryVp'];
  if (b.fromRegionId !== b.targetRegionId) {
    const army = state.regions[b.fromRegionId]!.army!;
    state.regions[b.fromRegionId]!.army = null;
    leaveSaruman(state, army, b.fromRegionId);
    // The dead first: a garrison that was under siege may be free now, and welcomes the army.
    tidyRegion(state, b.targetRegionId);
    join(state, army, b.targetRegionId);
  }
  const taken = enterRegion(state, side, b.targetRegionId);
  const points = state[side === 'fp' ? 'fpMilitaryVp' : 'shadowMilitaryVp'] - hadPoints;
  endBattle(state, outcome, `${lead}{${side}} ${taken ? `[take|takes] ${place}${points > 0 ? `: ${count(points, 'point')}` : ''}` : `[win|wins] in ${place}`}.`);
}

/** An army comes to a region, and is one with the army of its side there. */
export function join(state: WotrState, army: ArmyStack, regionId: string): void {
  const reg = state.regions[regionId]!;
  if (reg.army) mergeInto(reg.army, army);
  else reg.army = army;
  dropAboveTen(state, reg.army);
  noteWhere(state, army, regionId);
}

export function leaveSaruman(state: WotrState, army: ArmyStack, regionId: string): void {
  if (!army.minions.includes('saruman')) return;
  army.minions = army.minions.filter((m) => m !== 'saruman');
  state.regions[regionId]!.loneMinions.push('saruman');
}

/** The defenders leave the open field: behind the walls, or to another region. */
function withdraw(state: WotrState, where: string, lead = ''): void {
  const b = state.battle!;
  const side = otherSide(b.attackerSide);
  const reg = state.regions[b.targetRegionId]!;
  const army = reg.army!;
  reg.army = null;
  if (where === 'walls') {
    const outside = dropAboveTen(state, army, 5);
    reg.besiegedArmy = army;
    addLog(state, side, 'military', `${lead}{${side}} [withdraw|withdraws] behind the walls of ${placeName(b.targetRegionId)}.`);
    const from = state.regions[b.fromRegionId]!;
    const besiegers = from.army!;
    from.army = null;
    leaveSaruman(state, besiegers, b.fromRegionId);
    reg.army = besiegers;
    noteWhere(state, besiegers, b.targetRegionId);
    const { nation } = REGION_BY_ID[b.targetRegionId]!;
    if (nation) activateNation(state, nation, 'entered', b.targetRegionId);
    endBattle(state, 'walls', `{${side}} [hold|holds] out behind the walls${outside > 0 ? `, but ${count(outside, 'unit')} found no room there` : ''}. {${b.attackerSide}} [lay|lays] siege to ${placeName(b.targetRegionId)}.`);
    return;
  }
  leaveSaruman(state, army, b.targetRegionId);
  join(state, army, where);
  tidyRegion(state, where);
  if (b.fromRegionId === b.targetRegionId) {
    // The besiegers have run: the gates are open again.
    endBattle(state, 'retreated', `${lead}{${side}} [retreat|retreats] to ${placeName(where)}. The siege is over.`);
    return;
  }
  advance(state, 'retreated', `${lead}{${side}} [retreat|retreats] to ${placeName(where)}. `);
}

function endBattle(state: WotrState, outcome: BattleRecord['outcome'], end: string): void {
  const b = state.battle!;
  Object.assign(recordOf(state), { outcome, end });
  addLog(state, b.attackerSide, 'military', end);
  if (b.rearguard) {
    const reg = state.regions[b.fromRegionId]!;
    const home = b.sortie && reg.besiegedArmy ? 'besiegedArmy' : 'army';
    const stands = reg[home];
    // Behind the walls with everybody else, or alone in the field.
    if (stands?.side === b.attackerSide) mergeInto(stands, b.rearguard);
    else if (b.sortie && reg.army && reg.army.side !== b.attackerSide) reg.besiegedArmy = b.rearguard;
    else reg.army = b.rearguard;
  }
  tidyRegion(state, b.fromRegionId);
  tidyRegion(state, b.targetRegionId);
  // A stronghold whose last defenders have fallen in a sortie belongs to the besiegers.
  const reg = state.regions[b.targetRegionId]!;
  if (reg.army && REGION_BY_ID[b.targetRegionId]!.settlement && !reg.besiegedArmy) enterRegion(state, reg.army.side, b.targetRegionId);
  state.battle = null;
  state.phase = 'action_resolution';
  advanceActionTurn(state);
}

// ---- Who joins an attack or a march ----

export interface Party {
  going: ArmyStack;
  staying: ArmyStack | null;
}

/**
 * Splits an army for a march or an attack. Units of nations that are not at war stay behind when they have to,
 * and one unit stays if the player wants a garrison.
 */
export function splitArmy(state: WotrState, army: ArmyStack, { keepOne = false, warOnly = false }: { keepOne?: boolean; warOnly?: boolean }): Party {
  const going = copy(army);
  const staying = emptyStack(army.side);
  if (warOnly) {
    for (const u of going.units) {
      if (state.politics[u.nation].step > 0) {
        staying.units.push({ ...u });
        const leaders = going.leaders[u.nation as FpNationId];
        if (leaders) {
          staying.leaders[u.nation as FpNationId] = leaders;
          delete going.leaders[u.nation as FpNationId];
        }
        u.regular = u.elite = 0;
      }
    }
    going.units = going.units.filter((u) => u.regular + u.elite > 0);
  }
  if (keepOne && getArmyUnitCount(going) > 1 && getArmyUnitCount(staying) === 0) {
    const group = going.units.find((u) => u.regular > 0) ?? going.units[0]!;
    const kind = group.regular > 0 ? 'regular' : 'elite';
    group[kind] -= 1;
    staying.units.push({ nation: group.nation, regular: 0, elite: 0, [kind]: 1 });
    going.units = going.units.filter((u) => u.regular + u.elite > 0);
  }
  return { going, staying: getArmyUnitCount(staying) > 0 ? staying : null };
}

/** Dice and second tries of an army, for the words before an attack. */
export const strengthOf = (state: WotrState, army: ArmyStack): { dice: number; leads: number } => ({
  dice: getArmyCombatStrength(army), leads: Math.min(5, fullLeadership(army, state.minions.saruman.status === 'on_map')),
});

export const combatName = (key: CombatKey): string => capital(COMBAT[key].name);
