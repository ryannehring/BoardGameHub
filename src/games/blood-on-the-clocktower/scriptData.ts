import type { CharacterDef, CharacterId, CharacterTeam, ScriptId } from './types';

/** [id, name, team, ability, first-night order, other-night order, setup note] */
type Row = [CharacterId, string, CharacterTeam, string, number | null, number | null, string?];

const BMR: Row[] = [
  ["grandmother", "Grandmother", "townsfolk", "You start knowing a good player & their character. If the Demon kills them, you die too.", 40, 51],
  ["sailor", "Sailor", "townsfolk", "Each night, choose an alive player: either you or they are drunk until dusk. You can't die.", 11, 4],
  ["chambermaid", "Chambermaid", "townsfolk", "Each night, choose 2 alive players (not yourself): you learn how many woke tonight due to their ability.", 51, 70],
  ["exorcist", "Exorcist", "townsfolk", "Each night*, choose a player (different to last night): the Demon, if chosen, learns who you are then doesn't wake tonight.", null, 21],
  ["innkeeper", "Innkeeper", "townsfolk", "Each night*, choose 2 players: they can't die tonight, but 1 is drunk until dusk.", null, 9],
  ["gambler", "Gambler", "townsfolk", "Each night*, choose a player & guess their character: if you guess wrong, you die.", null, 10],
  ["gossip", "Gossip", "townsfolk", "Each day, you may make a public statement. Tonight, if it was true, a player dies.", null, 38],
  ["courtier", "Courtier", "townsfolk", "Once per game, at night, choose a character: they are drunk for 3 nights & 3 days.", 19, 8],
  ["professor", "Professor", "townsfolk", "Once per game, at night*, choose a dead player: if they are a Townsfolk, they are resurrected.", null, 43],
  ["minstrel", "Minstrel", "townsfolk", "When a Minion dies by execution, all other players (except Travellers) are drunk until dusk tomorrow.", null, null],
  ["tea_lady", "Tea Lady", "townsfolk", "If both your alive neighbours are good, they can't die.", null, null],
  ["pacifist", "Pacifist", "townsfolk", "Executed good players might not die.", null, null],
  ["fool", "Fool", "townsfolk", "The first time you die, you don't.", null, null],
  ["tinker", "Tinker", "outsider", "You might die at any time.", null, 49],
  ["moonchild", "Moonchild", "outsider", "When you learn that you died, publicly choose 1 alive player. Tonight, if it was a good player, they die.", null, 50],
  ["goon", "Goon", "outsider", "Each night, the 1st player to choose you with their ability is drunk until dusk. You become their alignment.", null, null],
  ["lunatic", "Lunatic", "outsider", "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night.", 8, 20],
  ["godfather", "Godfather", "minion", "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [−1 or +1 Outsider]", 21, 37, "−1 or +1 Outsider"],
  ["devils_advocate", "Devil's Advocate", "minion", "Each night, choose a living player (different to last night): if executed tomorrow, they don't die.", 22, 13],
  ["assassin", "Assassin", "minion", "Once per game, at night*, choose a player: they die, even if for some reason they could not.", null, 36],
  ["mastermind", "Mastermind", "minion", "If the Demon dies by execution (ending the game), play for 1 more day. If a player is then executed, their team loses.", null, null],
  ["zombuul", "Zombuul", "demon", "Each night*, if no-one died today, choose a player: they die. The 1st time you die, you live but register as dead.", null, 25],
  ["pukka", "Pukka", "demon", "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy.", 28, 26],
  ["shabaloth", "Shabaloth", "demon", "Each night*, choose 2 players: they die. A dead player you chose last night might be regurgitated.", null, 27],
  ["po", "Po", "demon", "Each night*, you may choose a player: they die. If your last choice was no-one, choose 3 players tonight.", null, 28],
];

const SNV: Row[] = [
  ["clockmaker", "Clockmaker", "townsfolk", "You start knowing how many steps from the Demon to its nearest Minion.", 41, null],
  ["dreamer", "Dreamer", "townsfolk", "Each night, choose a player (not yourself or Travellers): you learn 1 good and 1 evil character, 1 of which is correct.", 42, 56],
  ["snake_charmer", "Snake Charmer", "townsfolk", "Each night, choose an alive player: a chosen Demon swaps characters & alignments with you & is then poisoned.", 20, 11],
  ["mathematician", "Mathematician", "townsfolk", "Each night, you learn how many players’ abilities worked abnormally (since dawn) due to another character's ability.", 52, 71],
  ["flowergirl", "Flowergirl", "townsfolk", "Each night*, you learn if a Demon voted today.", null, 57],
  ["town_crier", "Town Crier", "townsfolk", "Each night*, you learn if a Minion nominated today.", null, 58],
  ["oracle", "Oracle", "townsfolk", "Each night*, you learn how many dead players are evil.", null, 59],
  ["savant", "Savant", "townsfolk", "Each day, you may visit the Storyteller to learn 2 things in private: 1 is true & 1 is false.", null, null],
  ["seamstress", "Seamstress", "townsfolk", "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment.", 43, 60],
  ["philosopher", "Philosopher", "townsfolk", "Once per game, at night, choose a good character: gain that ability. If this character is in play, they are drunk.", 2, 2],
  ["artist", "Artist", "townsfolk", "Once per game, during the day, privately ask the Storyteller any yes/no question.", null, null],
  ["juggler", "Juggler", "townsfolk", "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct.", null, 61],
  ["sage", "Sage", "townsfolk", "If the Demon kills you, you learn that it is 1 of 2 players.", null, 42],
  ["mutant", "Mutant", "outsider", "If you are “mad” about being an Outsider, you might be executed.", null, null],
  ["sweetheart", "Sweetheart", "outsider", "When you die, 1 player is drunk from now on.", null, 41],
  ["barber", "Barber", "outsider", "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters.", null, 40],
  ["klutz", "Klutz", "outsider", "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses.", null, null],
  ["evil_twin", "Evil Twin", "minion", "You & an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live.", 23, null],
  ["witch", "Witch", "minion", "Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability.", 24, 14],
  ["cerenovus", "Cerenovus", "minion", "Each night, choose a player & a good character: they are “mad” they are this character tomorrow, or might be executed.", 25, 15],
  ["pit_hag", "Pit-Hag", "minion", "Each night*, choose a player & a character they become (if not-in-play). If a Demon is made, deaths tonight are arbitrary.", null, 16],
  ["fang_gu", "Fang Gu", "demon", "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu & you die instead. [+1 Outsider]", null, 29, "+1 Outsider"],
  ["vigormortis", "Vigormortis", "demon", "Each night*, choose a player: they die. Minions you kill keep their ability & poison 1 Townsfolk neighbour. [−1 Outsider]", null, 32, "−1 Outsider"],
  ["no_dashii", "No Dashii", "demon", "Each night*, choose a player: they die. Your 2 Townsfolk neighbours are poisoned.", null, 30],
  ["vortox", "Vortox", "demon", "Each night*, choose a player: they die. Townsfolk abilities yield false info. Each day, if no-one is executed, evil wins.", null, 31],
];

const TRAVELLERS: Array<[ScriptId, ...Row]> = [
  ["trouble-brewing", "bureaucrat", "Bureaucrat", "traveller", "Each night, choose a player (not yourself): their vote counts as 3 votes tomorrow.", 1, 1],
  ["trouble-brewing", "thief", "Thief", "traveller", "Each night, choose a player (not yourself): their vote counts negatively tomorrow.", 1, 1],
  ["trouble-brewing", "gunslinger", "Gunslinger", "traveller", "Each day, after the 1st vote has been tallied, you may choose a player that voted: they die.", null, null],
  ["trouble-brewing", "scapegoat", "Scapegoat", "traveller", "If a player of your alignment is executed, you might be executed instead.", null, null],
  ["trouble-brewing", "beggar", "Beggar", "traveller", "You must use a vote token to vote. Dead players may choose to give you theirs. If so, you learn their alignment. You are sober & healthy.", null, null],
  ["bad-moon-rising", "apprentice", "Apprentice", "traveller", "On your 1st night, you gain a Townsfolk ability (if good), or a Minion ability (if evil).", 1, null],
  ["bad-moon-rising", "matron", "Matron", "traveller", "Each day, you may choose up to 3 sets of 2 players to swap seats. Players may not leave their seats to talk in private.", null, null],
  ["bad-moon-rising", "judge", "Judge", "traveller", "Once per game, if another player nominated, you may choose to force the current execution to pass or fail.", null, null],
  ["bad-moon-rising", "bishop", "Bishop", "traveller", "Only the Storyteller can nominate. At least 1 opposite player must be nominated each day.", null, null],
  ["bad-moon-rising", "voudon", "Voudon", "traveller", "Only you and the dead can vote. They don't need a vote token to do so. A 50% majority is not required.", null, null],
  ["sects-and-violets", "barista", "Barista", "traveller", "Each night, until dusk, 1) a player becomes sober, healthy and gets true info, or 2) their ability works twice. They learn which.", 1, 1],
  ["sects-and-violets", "harlot", "Harlot", "traveller", "Each night*, choose a living player: if they agree, you learn their character, but you both might die.", null, 1],
  ["sects-and-violets", "butcher", "Butcher", "traveller", "Each day, after the 1st execution, you may nominate again.", null, null],
  ["sects-and-violets", "bone_collector", "Bone Collector", "traveller", "Once per game, at night, choose a dead player: they regain their ability until dusk.", null, 1],
  ["sects-and-violets", "deviant", "Deviant", "traveller", "If you were funny today, you cannot die by exile.", null, null],
];

function toDef([id, name, team, ability, first, other, setupMod]: Row): CharacterDef {
  return {
    id,
    name,
    team,
    alignment: team === 'minion' || team === 'demon' ? 'evil' : 'good',
    ability,
    firstNightOrder: first,
    otherNightOrder: other,
    wakesFirstNight: first !== null,
    wakesOtherNights: other !== null,
    hasNightChoice: 'none',
    firstNightChoice: 'none',
    hasDayAbility: DAY_ABILITIES.includes(id),
    setupMod,
  };
}

const DAY_ABILITIES: CharacterId[] = [
  'gossip', 'savant', 'artist', 'juggler', 'gunslinger', 'matron', 'judge', 'butcher', 'beggar',
];

export const BMR_LIST: CharacterDef[] = BMR.map(toDef);
export const SNV_LIST: CharacterDef[] = SNV.map(toDef);
export const TRAVELLER_LIST: CharacterDef[] = TRAVELLERS.map(([, ...row]) => toDef(row));

export interface ScriptDef {
  id: ScriptId;
  name: string;
  short: string;
  blurb: string;
  characters: CharacterDef[];
  /** The five Travellers recommended for this edition. */
  travellers: CharacterId[];
}

export function travellersFor(scriptId: ScriptId): CharacterId[] {
  return TRAVELLERS.filter((row) => row[0] === scriptId).map((row) => row[1]);
}
