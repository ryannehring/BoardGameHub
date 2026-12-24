import { CHARACTERS } from './data';
import type { CharacterId, CharacterTeam } from './types';

/*
 * Characters in plain words, for people who play for the first time. The official ability text is always
 * one tap away.
 */

export const FACE: Record<CharacterId, string> = {
  washerwoman: '🧺', librarian: '📚', investigator: '🔍', chef: '🍳', empath: '💗', fortune_teller: '🔮', undertaker: '⚰️',
  monk: '🙏', ravenkeeper: '🐦', virgin: '👰', slayer: '🏹', soldier: '🛡️', mayor: '🎩',
  butler: '🤵', drunk: '🍺', recluse: '🏚️', saint: '😇',
  poisoner: '🧪', spy: '🕵️', scarlet_woman: '💋', baron: '🏰', imp: '😈',
  grandmother: '👵', sailor: '⚓', chambermaid: '🧹', exorcist: '📿', innkeeper: '🛏️', gambler: '🎲', gossip: '🗣️', courtier: '👑',
  professor: '🎓', minstrel: '🎻', tea_lady: '🍵', pacifist: '🕊️', fool: '🤡', tinker: '🔧', moonchild: '🌙', goon: '💪', lunatic: '🤪',
  godfather: '🌹', devils_advocate: '🖋️', assassin: '🗡️', mastermind: '🧠', zombuul: '🧟', pukka: '🦠', shabaloth: '👹', po: '🥀',
  clockmaker: '⏰', dreamer: '💤', snake_charmer: '🐍', mathematician: '🧮', flowergirl: '💐', town_crier: '🔔', oracle: '👁️',
  savant: '📜', seamstress: '🧵', philosopher: '🤔', artist: '🎨', juggler: '🤹', sage: '🧙', mutant: '🧬', sweetheart: '💝',
  barber: '💈', klutz: '🍌', evil_twin: '🎭', witch: '🧿', cerenovus: '🌀', pit_hag: '🍲', fang_gu: '👺', vigormortis: '💀',
  no_dashii: '🐙', vortox: '🌪️',
  bureaucrat: '📋', thief: '💰', gunslinger: '🤠', scapegoat: '🐐', beggar: '🥣', apprentice: '🔨', matron: '📏', judge: '⚖️',
  bishop: '⛪', voudon: '🕯️', barista: '☕', harlot: '💃', butcher: '🔪', bone_collector: '🦴', deviant: '🎈',
};

interface Plain {
  /** What this character can do */
  can: string;
  /** What to do or say by day, if there is more to say than about the whole team */
  tip?: string;
}

const PLAIN: Partial<Record<CharacterId, Plain>> = {
  washerwoman: { can: 'On the first night you get two names. One of the two is the good character you are told.', tip: 'Find out who of the two it is. That is a friend you can trust.' },
  librarian: { can: 'On the first night you get two names. One of the two is a certain Outsider: a good player with a handicap. Or you learn that there is no Outsider.', tip: 'Ask both of them who they are. The Outsider is on your side.' },
  investigator: { can: 'On the first night you get two names. One of the two is a certain Minion, so one of them is evil.', tip: 'Tell the town, and watch how the two react. The other one may be innocent.' },
  chef: { can: 'On the first night you learn how many pairs of evil players sit side by side.', tip: '0 means that no two evil players sit side by side. That helps later on.' },
  empath: { can: 'Every night you learn how many of your two living neighbors are evil.', tip: 'Tell the town your number. When a neighbor dies, you feel the next one.' },
  fortune_teller: { can: 'Every night you point at two players and learn if one of them is the Demon.', tip: 'Careful: one good player always looks like the Demon to you. So check twice.' },
  undertaker: { can: 'When somebody is executed, you learn that night who they really were.', tip: 'Tell the town in the morning. That shows who was lying.' },
  monk: { can: 'Every night except the first, you keep one other player safe from the Demon.', tip: 'If nobody dies in the night, it may have been you.' },
  ravenkeeper: { can: 'If you die at night, you may look at one player and learn who they are.', tip: 'Dead players can still talk. Tell everybody what you saw!' },
  virgin: { can: 'If the first player to nominate you is a Townsfolk, they are executed at once.', tip: 'Ask somebody you want to test to nominate you. If they die, they were a good Townsfolk.' },
  slayer: { can: 'Once per game, by day, you may shoot a player. If it is the Demon, they die. Anybody else is not hurt.', tip: 'You have only one arrow, so wait until you are fairly sure. But not too long: a dead Slayer can’t shoot.' },
  soldier: { can: 'The Demon can’t kill you.', tip: 'Pretend to know a lot, so that the Demon attacks you and nobody dies.' },
  mayor: { can: 'If only three players are alive and nobody is executed that day, your team wins. And if the Demon attacks you, somebody else may die instead.', tip: 'Win the town’s trust early. With three alive, ask them not to execute anybody.' },
  butler: { can: 'Every night you pick a master. The next day your vote only counts if they vote, too.', tip: 'Pick somebody you trust, and tell the town why you may not vote.' },
  recluse: { can: 'You are good, but others’ abilities may see you as evil, and even as a Minion or the Demon.', tip: 'Tell the town early, so that strange results about you make sense.' },
  saint: { can: 'If the town executes you, your team loses at once!', tip: 'When you are nominated, tell everybody who you are. Loudly!' },
  poisoner: { can: 'Every night you poison a player. What they learn may then be wrong, and what they do fails.', tip: 'Pick players who learn a lot. By day, pretend to be a good character.' },
  spy: { can: 'Every night you see who everybody is. Others’ abilities may see you as a good character.', tip: 'You know the truth, so your lies can fit perfectly.' },
  scarlet_woman: { can: 'If the Demon dies while at least five players are alive, you become the Demon.', tip: 'Look harmless. Your team may need you later.' },
  baron: { can: 'Because of you there are two more Outsiders than usual in this game.', tip: 'Your work is done. Pretend to be good, and point at other people.' },
  imp: { can: 'Every night except the first, you kill a player. If you pick yourself, a Minion becomes the Imp.', tip: 'By day, pretend to be a good character.' },
  bureaucrat: { can: 'Every night you choose another player. The next day their vote counts three times.' },
  thief: { can: 'Every night you choose another player. The next day their vote takes one away instead of adding one.' },
  gunslinger: { can: 'Every day, after the first count, you may shoot somebody who voted yes. They die.' },
  scapegoat: { can: 'If somebody on your team is about to be executed, it may hit you instead.' },
  beggar: { can: 'You can only vote if a dead player gives you their last vote. Then you also learn if they are good or evil.' },
  apprentice: { can: 'On your first night you get the ability of a good character if you are good, or of an evil one if you are evil.' },
  matron: { can: 'Every day you may have up to three pairs of players swap seats.' },
  judge: { can: 'Once per game, after somebody else has nominated, you alone decide: executed or not.' },
  bishop: { can: 'While you are here, only the Storyteller nominates people.' },
  voudon: { can: 'Only you and the dead can vote, as often as you like. The most votes are enough.' },
  barista: { can: 'Every night somebody gets a drink from you. Then they either hear the truth, or their ability works twice.' },
  harlot: { can: 'Every night except the first, you visit somebody. If they agree, you learn who they are, but both of you may die.' },
  butcher: { can: 'After the first execution of a day, you may nominate once more.' },
  bone_collector: { can: 'Once per game, at night, you give a dead player their ability back until the next evening.' },
  deviant: { can: 'If you were funny today, you can’t die when the town sends you away.' },
};

const TIP: Record<CharacterTeam, string> = {
  townsfolk: 'Tell the town what you know. But not too early: the Demon is listening.',
  outsider: 'You are good, but your ability can hurt your team. Tell people about it in time.',
  minion: 'Protect your Demon. By day, pretend to be a good character.',
  demon: 'By day, pretend to be a good character.',
  traveller: 'Everybody knows your character. Only you know if you are good or evil.',
};

/** What the character can do, in one or two short sentences. */
export const plainAbility = (c: CharacterId): string => PLAIN[c]?.can ?? CHARACTERS[c].ability;

/** The same, the way somebody would say it who claims to be this character. */
export const myAbility = (c: CharacterId): string =>
  plainAbility(c)
    .replace(/\bYou are\b/g, 'I am').replace(/\byou are\b/g, 'I am').replace(/\byou were\b/g, 'I was')
    .replace(/\bboth of you\b/g, 'both of us').replace(/\byou both\b/g, 'we both')
    .replace(/\byourself\b/g, 'myself').replace(/\bYour\b/g, 'My').replace(/\byour\b/g, 'my')
    .replace(/\b(kills?|executes?|nominates?|attacks?|chooses?|gives?|hits?|sends?|sees?|to|of|from) you\b/g, '$1 me')
    .replace(/\b[Yy]ou\b/g, 'I');

export const plainTip = (c: CharacterId): string => PLAIN[c]?.tip ?? TIP[CHARACTERS[c].team];

/** True when the plain words leave something out, so the official text is worth showing, too. */
export const hasPlainWords = (c: CharacterId): boolean => Boolean(PLAIN[c]);

export const TEAM_WORDS: Record<CharacterTeam, { one: string; many: string; text: string }> = {
  townsfolk: { one: 'Townsfolk', many: 'Townsfolk', text: 'Good. Their abilities help the town.' },
  outsider: { one: 'Outsider', many: 'Outsiders', text: 'Good, but their ability is a handicap.' },
  minion: { one: 'Minion', many: 'Minions', text: 'Evil. They help the Demon.' },
  demon: { one: 'Demon', many: 'Demons', text: 'Evil. The town has to find and execute it.' },
  traveller: { one: 'Traveller', many: 'Travellers', text: 'Guests. Everybody knows their character, but not if they are good or evil.' },
};
