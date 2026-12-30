import { COMPANIONS, REGION_BY_ID } from './mapData';
import {
  capital, characterName, count, eliteCount, getArmyUnitCount, getShortestDistance, isFree, leaderCount, nationUnits, nazgulLeadership, otherSide, placeName,
} from './wotrCore';
import type { ArmyStack, BattleState, CombatKey, CompanionId, FpNationId, Side, WotrState } from './types';

/* The lower half of the event cards: what they do in a battle, and when they can be used. */

export interface CombatOption {
  id: string;
  label: string;
  note?: string;
}

interface CombatRule {
  name: string;
  text: string;
  /** Why it cannot be used in this battle. */
  problem?: (at: Fight) => string | null;
  /** What its player has to choose together with it. */
  choose?: (at: Fight) => { text: string; options: CombatOption[] };
}

/** One battle, seen from the side that wants to use a card. */
interface Fight {
  state: WotrState;
  battle: BattleState;
  own: ArmyStack;
  enemy: ArmyStack;
  attacks: boolean;
}

const HOBBITS: readonly CompanionId[] = ['meriadoc', 'peregrin'];

const needsCompanion = ({ own }: Fight) => (own.companions.length > 0 ? null : 'Needs a companion in your army.');
const needsLeader = ({ own }: Fight) => (own.companions.length + leaderCount(own) > 0 ? null : 'Needs a Leader or a companion in your army.');
const needsElite = ({ own }: Fight) => (eliteCount(own) > 0 ? null : 'Needs an Elite in your army.');
const needsNazgul = (n: number) => (at: Fight) =>
  (at.battle.whiteRider ? 0 : nazgulLeadership(at.own)) >= n ? null : `Needs Nazgûl with a leadership of ${n} or more in your army.`;
const needsForest = ({ battle }: Fight) =>
  REGION_BY_ID[battle.targetRegionId]!.nation === 'rohan' || ['fangorn', 'orthanc'].includes(battle.targetRegionId) ? null : 'Only for a battle in Rohan, Fangorn or Orthanc.';
const needsFellowship = ({ state, battle }: Fight) =>
  state.fellowship.mordorStep === null && state.fellowship.regionId === battle.targetRegionId ? null : 'Only where the Fellowship was last seen.';

export const COMBAT: Record<CombatKey, CombatRule> = {
  // ---- Free Peoples ----
  daylight: { name: 'Daylight', text: 'The Shadow rolls at most 3 dice.' },
  no_quarter: { name: 'No Quarter', text: 'If you hit at all, you score 1 more hit.' },
  advantageous_position: {
    name: 'Advantageous Position', text: 'Only inside a nation of the Free Peoples. Each die of the Shadow counts 1 less. A 6 still hits.',
    problem: ({ battle }) => {
      const { nation } = REGION_BY_ID[battle.targetRegionId]!;
      return nation && !['sauron', 'isengard', 'southrons'].includes(nation) ? null : 'Only for a battle inside a nation of the Free Peoples.';
    },
  },
  scouts: {
    name: 'Scouts', text: 'Only when defending in the open field. Before any dice fall, your army retreats to a free region next to it, or behind its walls.',
    problem: (at) => (at.attacks || at.battle.isSiege ? 'Only when you defend in the open field.' : retreats(at.state, at.battle).length > 0 ? null : 'There is no free region to go to.'),
    choose: (at) => ({ text: 'Where does your army go?', options: retreats(at.state, at.battle) }),
  },
  shield_wall: { name: 'Shield-wall', text: 'If the Shadow scores 2 hits or more, one of them does not count.' },
  confusion: { name: 'Confusion', text: 'Each 1 that the Shadow rolls is a hit on its own army.' },
  sudden_strike: { name: 'Sudden Strike', text: 'Needs a Leader or a companion. Before the normal roll you attack with as many dice as you have leadership.', problem: needsLeader },
  charge: { name: 'Charge', text: 'Needs an Elite. Before the normal roll each of your Elites attacks with 1 die.', problem: needsElite },
  valour: { name: 'Valour', text: 'Needs an Elite. Each die of your first roll counts 1 more.', problem: needsElite },
  gift: { name: 'It is a gift', text: 'Only where the Fellowship was last seen. All your dice count 1 more, also in the second try.', problem: needsFellowship },
  blade_of_westernesse: {
    name: 'Blade of Westernesse', text: 'Needs Merry or Pippin against a minion. If your second try hits, one of those hits takes out a minion.',
    problem: ({ own, enemy }) => (!own.companions.some((c) => HOBBITS.includes(c)) ? 'Needs Merry or Pippin in your army.' : enemy.minions.length === 0 ? 'There is no minion in this battle.' : null),
  },
  mighty_attack: { name: 'Mighty Attack', text: 'Needs a companion. One companion gives up his leadership in this round. One die that missed becomes a hit.', problem: needsCompanion },
  secret_fire: {
    name: 'Servant of the Secret Fire', text: 'Needs Gandalf. Each die of your first roll counts 1 more.',
    problem: ({ own }) => (own.companions.some((c) => c.startsWith('gandalf')) ? null : 'Needs Gandalf in your army.'),
  },
  anduril: {
    name: 'Andúril', text: 'Needs Strider or Aragorn. Strider gives up his leadership in this round: one die that missed becomes a hit. With Aragorn it is two dice.',
    problem: ({ own }) => (own.companions.some((c) => c === 'strider' || c === 'aragorn') ? null : 'Needs Strider or Aragorn in your army.'),
  },
  heroic_death: {
    name: 'Heroic Death', text: 'Needs a Leader or a companion. If the Shadow hits, the one you choose dies: a Leader takes 1 hit away, a companion as many as his level.', problem: needsLeader,
    choose: ({ own }) => ({
      text: 'Who gives himself up if the Shadow hits?',
      options: [
        ...(Object.entries(own.leaders) as [FpNationId, number][]).filter(([, n]) => n > 0).map(([nation]) => ({ id: `leader:${nation}`, label: `A Leader of ${NATION_OF[nation]}`, note: 'Takes 1 hit away.' })),
        ...own.companions.map((c) => ({ id: c, label: COMPANIONS[c].name, note: `Takes up to ${count(COMPANIONS[c].level, 'hit')} away.` })),
      ],
    }),
  },
  daring_defiance: { name: 'Daring Defiance', text: 'Needs a companion. All your companions give up their leadership in this round. The card of the Shadow does nothing.', problem: needsCompanion },
  fateful_strike: { name: 'Fateful Strike', text: 'Needs a Leader or a companion. If your second try hits, a Nazgûl falls as well. With 2 hits it is a minion, if there is one.', problem: needsLeader },
  brave_stand: { name: 'Brave Stand', text: 'Needs a companion. The Shadow rolls 1 die less for each of your companions, but at least 1.', problem: needsCompanion },
  ents_rage: { name: 'Ents’ Rage', text: 'Only in Rohan, Fangorn or Orthanc. Each die of your first roll counts 2 more.', problem: needsForest },
  huorn_dark: { name: 'Huorn-dark', text: 'Only in Rohan, Fangorn or Orthanc. The Shadow rolls at most 2 dice.', problem: needsForest },
  nameless_wood: { name: 'Nameless Wood', text: 'Only in Rohan, Fangorn or Orthanc. If you hit at all, you score 2 more hits.', problem: needsForest },

  // ---- Shadow ----
  deadly_strife: { name: 'Deadly Strife', text: 'All dice of both armies count 2 more, also in the second try.' },
  desperate_battle: { name: 'Desperate Battle', text: 'All dice of both armies count 1 more, also in the second try.' },
  onslaught: {
    name: 'Onslaught', text: 'Needs at least 2 units (or 1 Elite). After the losses you take up to 4 hits on your own units. For each one you roll a die, and a 4 or more hits.',
    problem: ({ own }) => (getArmyUnitCount(own) + eliteCount(own) > 1 ? null : 'Your army is too small for it.'),
    choose: ({ own }) => ({
      text: 'How many hits do you take on your own units after the losses?',
      options: [1, 2, 3, 4].filter((n) => n < getArmyUnitCount(own) + eliteCount(own)).map((n) => ({ id: String(n), label: count(n, 'hit'), note: `${count(n, 'more die', 'more dice')} for you.` })),
    }),
  },
  relentless_assault: {
    name: 'Relentless Assault', text: 'Needs at least 2 units (or 1 Elite). Before the roll you take 1 or 2 hits on your own units. Each die of your first roll counts as much more.',
    problem: ({ own }) => (getArmyUnitCount(own) + eliteCount(own) > 1 ? null : 'Your army is too small for it.'),
    choose: ({ own }) => ({
      text: 'How many hits do you take on your own units?',
      options: [1, 2].filter((n) => n < getArmyUnitCount(own) + eliteCount(own)).map((n) => ({ id: String(n), label: count(n, 'hit'), note: `Your dice count ${n} more.` })),
    }),
  },
  devilry_of_orthanc: {
    name: 'Devilry of Orthanc', text: 'Only when storming a stronghold with a unit of Isengard. Each die of your first roll counts 1 more.',
    problem: ({ own, battle, attacks }) => (nationUnits(own, 'isengard') === 0 ? 'Needs a unit of Isengard in your army.' : battle.isSiege && attacks ? null : 'Only when you storm a stronghold.'),
  },
  great_host: { name: 'Great Host', text: 'After the losses: if you have at least twice as many units as the enemy, you score 1 more hit.' },
  mumakil: {
    name: 'Mûmakil', text: 'Needs an Elite of the Southrons. Each die of your first roll counts 1 more. If you hit more often than the enemy, you score 1 more hit.',
    problem: ({ own }) => (eliteCount(own, 'southrons') > 0 ? null : 'Needs an Elite of the Southrons in your army.'),
  },
  swarm_of_bats: { name: 'Swarm of Bats', text: 'The card of the Free Peoples does nothing. If they use none, your second try counts 1 more.' },
  we_come_to_kill: { name: 'We Come to Kill', text: 'Needs an Elite. After the losses each of your Elites attacks once more with 1 die.', problem: needsElite },
  dark_lord: { name: 'One for the Dark Lord', text: 'Only where the Fellowship was last seen. All your dice count 1 more, also in the second try.', problem: needsFellowship },
  cruel_as_death: { name: 'Cruel as Death', text: 'Needs Nazgûl leadership of 2 or more. Your Nazgûl give up 2 leadership in this round. Each die of your first roll counts 1 more.', problem: needsNazgul(2) },
  they_are_terrible: { name: 'They are Terrible', text: 'Needs Nazgûl. Your Nazgûl give up 1 leadership in this round. Each die of your second try counts 1 more.', problem: needsNazgul(1) },
  black_breath: { name: 'Black Breath', text: 'Needs Nazgûl. If your second try hits, a Leader falls as well, or a companion whose level is not higher than the number of those hits.', problem: needsNazgul(1) },
  dread_and_despair: {
    name: 'Dread and Despair', text: 'Needs Nazgûl. Your Nazgûl give up some leadership in this round. For each point the Free Peoples roll 1 die less, but at least 1.', problem: needsNazgul(1),
    choose: ({ own }) => ({
      text: 'How much leadership do your Nazgûl give up?',
      options: Array.from({ length: Math.min(5, nazgulLeadership(own)) }, (_, i) => ({ id: String(i + 1), label: String(i + 1), note: `${count(i + 1, 'die', 'dice')} less for the Free Peoples.` })),
    }),
  },
  foul_stench: { name: 'Foul Stench', text: 'Needs Nazgûl. If your Nazgûl have at least as much leadership as the enemy, the enemy gets no second try.', problem: needsNazgul(1) },
  words_of_power: {
    name: 'Words of Power', text: 'Needs Nazgûl, against a companion. One companion loses his leadership and his gifts for this round.',
    problem: (at) => needsNazgul(1)(at) ?? (at.enemy.companions.length > 0 ? null : 'There is no companion in this battle.'),
    choose: ({ enemy }) => ({ text: 'Which companion?', options: enemy.companions.map((c) => ({ id: c, label: capital(characterName(c)) })) }),
  },
  durins_bane: {
    name: 'Durin’s Bane', text: 'Only within 2 regions of Moria. Before the normal roll you attack with 3 dice. A 4 or more hits.',
    problem: ({ battle }) => (getShortestDistance('moria', battle.targetRegionId) <= 2 ? null : 'Only within 2 regions of Moria.'),
  },
};

const NATION_OF: Record<FpNationId, string> = { dwarves: 'the Dwarves', elves: 'the Elves', north: 'the North', rohan: 'Rohan', gondor: 'Gondor' };

export const armyIn = (state: WotrState, battle: BattleState, side: Side): ArmyStack | null => {
  const attacks = side === battle.attackerSide;
  const reg = state.regions[attacks ? battle.fromRegionId : battle.targetRegionId]!;
  // Whoever storms a stronghold stands before it, and whoever breaks out comes from inside.
  return (attacks ? battle.sortie : battle.isSiege) ? reg.besiegedArmy : reg.army;
};

/** Where the defenders can go: behind their own walls, or to a free region next to them. */
export function retreats(state: WotrState, battle: BattleState): (CombatOption & { regionId?: string })[] {
  const side = otherSide(battle.attackerSide);
  const army = armyIn(state, battle, side);
  if (battle.isSiege || !army) return [];
  const here = REGION_BY_ID[battle.targetRegionId]!;
  const reg = state.regions[here.id]!;
  const walls = here.settlement === 'stronghold' && reg.control === side && !reg.besiegedArmy;
  const units = getArmyUnitCount(army);
  return [
    ...(walls ? [{ id: 'walls', label: 'Behind the walls', note: units > 5 ? `Only 5 units find room. You lose ${units - 5}.` : 'The enemy then lays siege.' }] : []),
    ...here.neighbors
      .filter((id) => id !== battle.fromRegionId && isFree(state, side, id) && getArmyUnitCount(state.regions[id]!.army) + units <= 10)
      .map((id) => ({ id, regionId: id, label: `To ${placeName(id)}` })),
  ];
}

const fightOf = (state: WotrState, side: Side): Fight | null => {
  const battle = state.battle;
  const own = battle && armyIn(state, battle, side);
  const enemy = battle && armyIn(state, battle, otherSide(side));
  return own && enemy ? { state, battle, own, enemy, attacks: battle.attackerSide === side } : null;
};

/** Why this card cannot be used in the battle right now. */
export function combatProblem(state: WotrState, side: Side, key: CombatKey): string | null {
  const at = fightOf(state, side);
  return at ? COMBAT[key].problem?.(at) ?? null : 'There is no battle.';
}

/** What has to be chosen together with this card. */
export function combatChoice(state: WotrState, side: Side, key: CombatKey): { text: string; options: CombatOption[] } | null {
  const at = fightOf(state, side);
  return at ? COMBAT[key].choose?.(at) ?? null : null;
}
