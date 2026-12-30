import type { CombatKey, EventCardDef, EventDeckKind, EventDieIcon } from './types';

export const DECK_SHEET_URLS: Record<EventDeckKind, { face: string; back: string }> = {
  fp_strategy: { face: '/assets/wotr/cards/sliced/fp_strategy', back: '/assets/wotr/cards/fp_strategy_back.webp' },
  fp_character: { face: '/assets/wotr/cards/sliced/fp_character', back: '/assets/wotr/cards/fp_character_back.webp' },
  sh_strategy: { face: '/assets/wotr/cards/sliced/sh_strategy', back: '/assets/wotr/cards/sh_strategy_back.webp' },
  sh_character: { face: '/assets/wotr/cards/sliced/sh_character', back: '/assets/wotr/cards/sh_character_back.webp' },
};

export const CHARACTER_SHEET_URL = '/assets/wotr/cards/sliced/characters';
export const RING_BEARERS_SPRITE_INDEX = 20;

/**
 * The 96 event cards: number, picture, name, die, initiative, use in a battle, and what the card does when a die
 * plays it. The text is what the engine does: wotrCards.test.ts reads it and checks.
 */
type Row = [number: number, picture: number, name: string, die: EventDieIcon, initiative: number, combat: CombatKey, text: string];

const TREEBEARD =
  'You need Gandalf the White in play and a companion in Fangorn. Roll 3 dice against the Shadow army in Orthanc: a 4 or more hits. If the whole army falls, its Nazgûl and minions fall too. Saruman falls if he is alone there. If Gandalf the White is in Fangorn or Rohan, you may play one more Character card without a die.';

const FP_STRATEGY: readonly Row[] = [
  [1, 6, 'The Last Battle', 'army', 3, 'daylight', 'You need Aragorn with an army outside the lands of the Free Peoples. The card stays on the table: dice that move the Fellowship do not go into the Hunt Box. It leaves when the Fellowship shows itself or is found.'],
  [2, 8, 'A Power too Great', 'army', 5, 'no_quarter', 'The Elves move 1 step closer to war. The card stays on the table: Shadow armies cannot enter or attack Lórien, Rivendell and the Grey Havens. The Shadow can remove it with any die and two cards of its hand, one with the Army sign and one with the Character sign.'],
  [3, 14, 'The Power of Tom Bombadil', 'army', 3, 'advantageous_position', 'The North moves 1 step closer to war. The card stays on the table: Shadow armies cannot enter or attack the Old Forest, the Shire and Buckland. The Shadow can remove it with any die and two cards of its hand, one with the Army sign and one with the Character sign.'],
  [4, 21, 'Book of Mazarbul', 'muster', 3, 'advantageous_position', 'Move any of your companions who have left the Fellowship. If one is in Erebor or Ered Luin then, the Dwarves are active and at war at once.'],
  [5, 16, 'The Spirit of Mordor', 'army', 1, 'scouts', 'Choose a Shadow army with units of 2 nations or more. Roll 5 dice: each 5 or 6 is a hit on it.'],
  [6, 27, 'Faramir’s Rangers', 'army', 6, 'shield_wall', 'Choose a Shadow army in Osgiliath, North Ithilien or South Ithilien. Roll 3 dice: each 5 or 6 is a hit on it. If you have an army in Osgiliath then, 1 unit and 1 Leader of Gondor join it.'],
  [7, 28, 'Fear! Fire! Foes!', 'muster', 6, 'shield_wall', 'Move any of your companions who have left the Fellowship. If one is in the Shire or Bree then, the North is active and at war at once.'],
  [8, 19, 'Wisdom of Elrond', 'muster', 4, 'confusion', 'Choose one of your nations. It is active now and moves 1 step closer to war.'],
  [9, 15, 'The Red Arrow', 'muster', 1, 'scouts', 'Gondor has to be active. Rohan moves 1 step closer to war, and 1 unit and 1 Leader of Rohan come to Edoras.'],
  [10, 2, 'Help Unlooked For', 'army', 5, 'no_quarter', 'One of your armies attacks a Shadow army that besieges a stronghold next to it. In the whole battle the Shadow rolls 1 die less for each of your units behind the walls, but at least 1.'],
  [11, 7, 'Paths of the Woses', 'army', 2, 'sudden_strike', 'Rohan has to be at war. One army goes from Rohan straight to Minas Tirith, also out of a siege. If the Shadow stands there, it goes to a free region next to Minas Tirith.'],
  [12, 18, 'Through a Day and a Night', 'army', 4, 'confusion', 'One of your armies with a companion marches up to 2 regions.'],
  [13, 23, 'Círdan’s Ships', 'muster', 2, 'charge', 'The Elves have to be at war. 2 units of the Elves land on a coast where you have an army.'],
  [14, 1, 'Guards of the Citadel', 'muster', 2, 'charge', '1 unit and 1 Leader of Gondor come to Minas Tirith.'],
  [15, 22, 'Celeborn’s Galadhrim', 'muster', 3, 'daylight', '1 unit of the Elves comes to Lórien. Draw 1 Strategy card.'],
  [16, 10, 'Riders of Théoden', 'muster', 3, 'daylight', '1 unit and 1 Leader of Rohan come to Edoras, or to a region of Rohan with a companion.'],
  [17, 0, 'Grimbeorn the Old, Son of Beorn', 'muster', 1, 'scouts', '1 unit and 1 Leader of the North come to Carrock.'],
  [18, 3, 'Imrahil of Dol Amroth', 'muster', 6, 'shield_wall', '1 unit and 1 Leader of Gondor come to Dol Amroth.'],
  [19, 5, 'King Brand’s Men', 'muster', 6, 'shield_wall', '2 Regulars of the North come to Dale. Draw 1 Strategy card.'],
  [20, 12, 'Swords in Eriador', 'muster', 3, 'advantageous_position', '1 unit of the North comes to the Shire and 1 unit of the Dwarves to Ered Luin. Draw 1 Strategy card.'],
  [21, 4, 'Kindred of Glorfindel', 'muster', 3, 'advantageous_position', '1 unit of the Elves comes to Rivendell. Draw 1 Strategy card.'],
  [22, 24, 'Dáin Ironfoot’s Guard', 'muster', 3, 'valour', '1 unit and 1 Leader of the Dwarves come to Erebor.'],
  [23, 25, 'Éomer, Son of Éomund', 'muster', 3, 'valour', '1 unit and 1 Leader of Rohan come to a city, town or stronghold of Rohan that is free.'],
  [24, 17, 'Thranduil’s Archers', 'muster', 3, 'valour', '1 unit of the Elves comes to the Woodland Realm. Draw 1 Strategy card.'],
];

const FP_CHARACTER: readonly Row[] = [
  [1, 31, 'Elven Cloaks', 'character', 3, 'gift', 'A special Hunt tile with a 0 waits for Mordor. It joins the others when the Fellowship enters.'],
  [2, 32, 'Elven Rope', 'character', 3, 'gift', 'A special Hunt tile with a 0 waits for Mordor. It joins the others when the Fellowship enters.'],
  [3, 8, 'Phial of Galadriel', 'character', 3, 'gift', 'A special Hunt tile waits for Mordor: it takes 2 Corruption away. It joins the others when the Fellowship enters.'],
  [4, 11, 'Sméagol Helps Nice Master', 'character', 3, 'gift', 'A special Hunt tile waits for Mordor: it takes 1 Corruption away. It joins the others when the Fellowship enters.'],
  [5, 6, 'Mithril Coat and Sting', 'character', 6, 'blade_of_westernesse', 'Stays on the table. When a Hunt tile is drawn, you can use the card up: a second tile counts instead, and the first one goes back.'],
  [6, 26, 'Axe and Bow', 'character', 4, 'mighty_attack', 'Gimli or Legolas has to be with the Fellowship. The card stays on the table: when a Hunt tile does damage, you can use the card to take 1 damage away. It leaves with the last of the two.'],
  [7, 36, 'Horn of Gondor', 'character', 4, 'mighty_attack', 'Boromir has to be with the Fellowship. The card stays on the table: when a Hunt tile does damage, you can use the card to take 1 damage away. It leaves with Boromir.'],
  [8, 23, 'Wizard’s Staff', 'character', 3, 'secret_fire', 'Gandalf the Grey has to be with the Fellowship. The card stays on the table: when a Hunt tile would be drawn, you can use the card up instead. It leaves with Gandalf.'],
  [9, 25, 'Athelas', 'character', 4, 'anduril', 'Roll 3 dice. Each 5 or 6 takes 1 Corruption away. If Strider guides the Fellowship, a 3 is enough.'],
  [10, 18, 'There is Another Way', 'character', 6, 'heroic_death', 'Takes 1 Corruption away. If Gollum guides the Fellowship, you may also hide it, or move it one step with the usual search.'],
  [11, 2, 'I Will Go Alone', 'character', 0, 'daring_defiance', 'One or more companions leave the Fellowship together and go 1 region farther than usual. Then 1 Corruption less.'],
  [12, 27, 'Bilbo’s Song', 'character', 6, 'fateful_strike', 'Takes 1 Corruption away, or 2 if Gollum guides the Fellowship.'],
  [13, 5, 'Mirror of Galadriel', 'character', 6, 'heroic_death', 'One of your unused Character dice becomes a Will of the West. If the Fellowship is in Lórien and Lórien is yours, 1 Corruption less as well.'],
  [14, 28, 'Challenge of the King', 'character', 2, 'sudden_strike', 'Strider or Aragorn has to be with an army in Gondor or Rohan. 3 Hunt tiles are drawn. Three Eyes: he dies, and all tiles go back. Otherwise every Eye among them is out of the game, and the others go back.'],
  [15, 35, 'Gwaihir the Windlord', 'character', 0, 'daring_defiance', 'One or more companions leave the Fellowship together, or move together on the map, as if their level were 4. They may end behind the walls of a stronghold under siege.'],
  [16, 21, 'We Prove the Swifter', 'character', 0, 'daring_defiance', 'One or more companions leave the Fellowship together, or move together on the map, 2 regions farther than usual. They may end behind the walls of a stronghold under siege.'],
  [17, 17, 'There and Back Again', 'character', 3, 'brave_stand', 'You may let one or more companions leave the Fellowship together, 1 region farther than usual. If Gimli or Legolas is in Dale, Erebor or the Woodland Realm then: the Dwarves and the North are active, and the Dwarves, the Elves and the North move 1 step closer to war.'],
  [18, 30, 'The Eagles are Coming!', 'character', 6, 'heroic_death', 'You need an army with a companion in or next to a Shadow army with Nazgûl. Roll 1 die for each Nazgûl there, up to 5: a 5 or 6 takes one out. The others flee to a stronghold of Sauron. The Witch-king is not harmed.'],
  [19, 20, 'The Ents Awake: Treebeard', 'character', 3, 'ents_rage', TREEBEARD],
  [20, 1, 'The Ents Awake: Huorns', 'character', 3, 'huorn_dark', TREEBEARD],
  [21, 33, 'The Ents Awake: Entmoot', 'character', 5, 'nameless_wood', TREEBEARD],
  [22, 29, 'Dead Men of Dunharrow', 'character', 2, 'sudden_strike', 'Strider or Aragorn has to be in Rohan. He goes to Erech, Lamedon or Pelargir, with any companions who are with him. A Shadow army there takes as many hits as 1 die shows, and the rest retreats. Then up to 3 Regulars of Gondor join him.'],
  [23, 0, 'House of the Stewards', 'character', 3, 'brave_stand', 'Boromir has to be in Gondor. 1 unit of Gondor joins him. Draw 2 Strategy cards.'],
  [24, 15, 'The Grey Company', 'character', 3, 'brave_stand', 'Strider or Aragorn has to be with an army. 1 Regular there becomes an Elite of the same nation. Draw 2 Strategy cards.'],
];

const SH_STRATEGY: readonly Row[] = [
  [1, 19, 'Return to Valinor', 'army', 3, 'deadly_strife', 'You have to hold a stronghold of the Elves. In each of their other strongholds that is not under siege, roll 1 die for each unit of the Elves, up to 5. Each 6 is a hit on that army.'],
  [2, 26, 'The Fighting Uruk-hai', 'army', 7, 'onslaught', 'Saruman has to be in play. An army with a unit of Isengard storms the stronghold it besieges, for 3 rounds without giving up an Elite. In the first round the Free Peoples can use a card only if a companion is there.'],
  [3, 4, 'Denethor’s Folly', 'army', 3, 'devilry_of_orthanc', 'Only while Minas Tirith is under siege. One Leader there is lost. The card stays on the table: the Free Peoples can use no cards in battles at Minas Tirith. They can remove it with a Will of the West die, or with any die if Gandalf or Aragorn is there.'],
  [4, 25, 'The Day Without Dawn', 'army', 3, 'relentless_assault', 'All your nations have to be at war. The Free Peoples lose all their unused Will of the West dice.'],
  [5, 29, 'Threats and Promises', 'muster', 3, 'devilry_of_orthanc', 'Stays on the table. The Free Peoples cannot use a Muster die to move a nation that is not active closer to war. It leaves when one of their nations moves closer to war because of an attack or a companion.'],
  [6, 23, 'Stormcrow', 'muster', 7, 'great_host', 'The Fellowship or a companion has to be inside a nation of the Free Peoples that is not at war. This nation moves 1 step back, and the Free Peoples have to give up one of its units or Leaders.'],
  [7, 21, 'Shadows Gather', 'army', 3, 'mumakil', 'One of your armies marches up to 3 regions and joins another one that is not under siege.'],
  [8, 28, 'The Shadow Lengthens', 'army', 3, 'mumakil', 'Up to 2 of your armies march up to 2 regions each. Each one joins another army that is not under siege.'],
  [9, 27, 'The Shadow is Moving', 'army', 0, 'swarm_of_bats', 'All your nations have to be at war. Up to 4 different armies march 1 region each.'],
  [10, 3, 'Corsairs of Umbar', 'army', 3, 'deadly_strife', 'The Southrons have to be at war. The army of Umbar sails to a coast of Gondor. If an army of the Free Peoples is there, it attacks and cannot stop. If the place is already under siege, it joins your army there.'],
  [11, 17, 'Rage of the Dunlendings', 'muster', 3, 'relentless_assault', 'Isengard has to be at war. 2 Regulars of Isengard come to a free region next to North or South Dunland. Up to 4 units of Isengard from Dunland may join them.'],
  [12, 18, 'Return of the Witch-king', 'muster', 0, 'swarm_of_bats', 'The Witch-king has to be in play. He goes to Angmar, and 2 Regulars and 1 Elite of Sauron come there.'],
  [13, 7, 'Half-orcs and Goblin-men', 'army', 7, 'we_come_to_kill', 'Isengard has to be at war. 1 unit of Isengard joins one of your armies, wherever it is.'],
  [14, 14, 'Olog-hai', 'army', 7, 'we_come_to_kill', 'Sauron has to be at war. 1 unit of Sauron joins one of your armies, wherever it is.'],
  [15, 8, 'Hill-trolls', 'army', 7, 'we_come_to_kill', 'Sauron has to be at war. 2 Regulars of Sauron, wherever they are, become Elites.'],
  [16, 1, 'A New Power is Rising', 'muster', 7, 'great_host', 'Saruman has to be in play. 2 Regulars of Isengard come to North Dunland, 2 to South Dunland, and 2 units to Orthanc.'],
  [17, 11, 'Many Kings to the Service of Mordor', 'muster', 7, 'great_host', '2 Regulars of the Southrons come to each of 3 of their cities, towns or strongholds.'],
  [18, 10, 'The King is Revealed', 'muster', 3, 'relentless_assault', 'Aragorn has to be in play. 5 Regulars of Sauron and 1 Nazgûl come to Minas Morgul.'],
  [19, 22, 'Shadows on the Misty Mountains', 'muster', 7, 'onslaught', '2 units of Sauron and 1 Nazgûl come to Mount Gram or Moria.'],
  [20, 15, 'Orcs Multiplying Again', 'muster', 7, 'onslaught', '3 Regulars of Sauron come to Dol Guldur and 3 to Mount Gundabad.'],
  [21, 9, 'Horde From the East', 'muster', 3, 'deadly_strife', 'The Southrons have to be at war. 5 of their Regulars come to East Rhûn, South Rhûn, Khand or Far Harad.'],
  [22, 12, 'Monsters Roused', 'muster', 3, 'desperate_battle', '1 Regular of Sauron comes to each of Angmar, the Ettenmoors and the Weather Hills, and 1 Elite of Sauron to the Trollshaws.'],
  [23, 13, 'Musterings of Long-planned War', 'muster', 3, 'desperate_battle', 'All your nations have to be at war. 5 Regulars of the Southrons come to Gorgoroth and 5 Regulars of Sauron to Nurn.'],
  [24, 16, 'Pits of Mordor', 'muster', 3, 'desperate_battle', 'Sauron has to be at war. 2 Regulars of Sauron come to each of 3 of his strongholds.'],
];

const SHELTERED = 'Not while the Fellowship is in a city, town or stronghold of the Free Peoples.';
const ON_THE_WAY = 'The Fellowship must have moved since it was last seen.';

const SH_CHARACTER: readonly Row[] = [
  [1, 14, 'Shelob’s Lair', 'character', 3, 'dark_lord', 'A special Hunt tile waits for Mordor: it does as much damage as a die shows, and the Fellowship stops. It joins the others when the Fellowship enters.'],
  [2, 20, 'The Ring is Mine!', 'character', 3, 'dark_lord', 'A special Hunt tile waits for Mordor: an Eye, the Fellowship is found, and it stops. It joins the others when the Fellowship enters.'],
  [3, 10, 'On, On They Went', 'character', 3, 'dark_lord', 'A special Hunt tile waits for Mordor: 3 damage, and the Fellowship stops. It joins the others when the Fellowship enters.'],
  [4, 32, 'Give it to Uss!', 'character', 3, 'dark_lord', 'A special Hunt tile waits for Mordor: 1 damage, the Fellowship is found, and it stops. It joins the others when the Fellowship enters.'],
  [5, 11, 'Orc Patrol', 'character', 3, 'cruel_as_death', `${SHELTERED} Draw a Hunt tile. An Eye or a special tile of the Free Peoples does nothing.`],
  [6, 2, 'Isildur’s Bane', 'character', 3, 'cruel_as_death', `${SHELTERED} Draw a Hunt tile. All of its damage is Corruption: nobody can take it away. An Eye or a special tile of the Free Peoples does nothing.`],
  [7, 31, 'Foul Thing from the Deep', 'character', 4, 'they_are_terrible', `${SHELTERED} Draw a Hunt tile. If it does damage, a companion drawn by chance has to give himself up first. An Eye or a special tile of the Free Peoples does nothing.`],
  [8, 19, 'The Nazgûl Strike!', 'character', 6, 'black_breath', `${ON_THE_WAY} Move any of your Nazgûl. If one is in the region of the Fellowship then, choose: search for it as if it had moved, or the Free Peoples lose a Character card from the table.`],
  [9, 27, 'Candles of Corpses', 'character', 3, 'dread_and_despair', `${SHELTERED} Roll 3 dice. Each 4 or more is 1 Corruption. If Gollum guides the Fellowship, only a 6 is.`],
  [10, 7, 'Nazgûl Search', 'character', 3, 'foul_stench', `${ON_THE_WAY} Move any of your Nazgûl. If one is in the region of the Fellowship then, the Fellowship is found.`],
  [11, 28, 'Cruel Weather', 'character', 3, 'cruel_as_death', `${ON_THE_WAY} Its figure goes to a region next to it. You choose which one.`],
  [12, 6, 'Morgul Wound', 'character', 6, 'black_breath', 'The Fellowship has to be found. It takes 1 Corruption, or 2 if it has 3 or less.'],
  [13, 5, 'Lure of the Ring', 'character', 4, 'they_are_terrible', 'The Fellowship has to be found. A companion is drawn by chance. The Free Peoples choose: he dies, or the Fellowship takes as much Corruption as his level. If Gollum guides it, it takes 1 Corruption.'],
  [14, 26, 'The Breaking of the Fellowship', 'character', 3, 'dread_and_despair', 'The Fellowship has to be found. A Hunt tile is drawn. An Eye or a special tile of the Free Peoples does nothing. Otherwise as many companions as its number leave the Fellowship and stay where it is. If Gollum guides it, it takes 1 Corruption.'],
  [15, 23, 'Worn with Sorrow and Toil', 'character', 1, 'words_of_power', 'Stays on the table. When a companion gives himself up, the Free Peoples also lose a Character card: from the table, or by chance from the hand. It leaves when the Fellowship shows itself in a city or stronghold of the Free Peoples.'],
  [16, 30, 'Flocks of Crebain', 'character', 4, 'they_are_terrible', 'Stays on the table. You can use it up before a search: each die counts 1 more. It leaves when the Fellowship shows itself in a city or stronghold of the Free Peoples.'],
  [17, 25, 'Balrog of Moria', 'character', 2, 'durins_bane', 'Stays on the table. You can use it up when the Fellowship shows itself or is found and its way leads through Moria: one more Hunt tile is drawn. From the table it can also help in a battle.'],
  [18, 4, 'The Lidless Eye', 'character', 1, 'words_of_power', 'Up to 3 of your unused dice become Eyes and go into the Hunt Box.'],
  [19, 29, 'Dreadful Spells', 'character', 3, 'devilry_of_orthanc', 'You need an army with Nazgûl next to an army of the Free Peoples. Roll as many dice as you have Nazgûl there, up to 5: a 5 or 6 is a hit.'],
  [20, 0, 'Grond, Hammer of the Underworld', 'character', 3, 'dread_and_despair', 'The Witch-king has to be with an army that besieges a stronghold. It storms the walls for 3 rounds without giving up an Elite. In the first round the Free Peoples can use a card only if a companion is there.'],
  [21, 12, 'The Palantír of Orthanc', 'character', 3, 'cruel_as_death', 'Saruman has to be in play. The card stays on the table: after you play a card with an Event die, draw another one. The Free Peoples can remove it with a Will of the West die, or with any die and an Elven Ring. It leaves if Saruman falls.'],
  [22, 22, 'Wormtongue', 'character', 3, 'foul_stench', 'Saruman has to be in play. The card stays on the table: Rohan only becomes active through a companion, or if the Fellowship shows itself in Edoras or Helm’s Deep, or if you attack one of them. It leaves then, or if Saruman falls.'],
  [23, 13, 'The Ringwraiths Are Abroad', 'character', 1, 'words_of_power', 'Move any of your Nazgûl. Then up to 2 armies with a Nazgûl march, or one of them attacks.'],
  [24, 15, 'The Black Captain Commands', 'character', 3, 'foul_stench', 'The Witch-king has to be in play. 2 Nazgûl join him, or you move any of your Nazgûl. Then his army may march or attack.'],
];

const deck = (kind: EventDeckKind, rows: readonly Row[]): EventCardDef[] =>
  rows.map(([number, spriteIndex, name, eventIcon, initiative, combat, text]) => ({
    id: `${kind}_${String(number).padStart(2, '0')}`, deck: kind, side: kind.startsWith('fp') ? 'fp' : 'shadow',
    number, spriteIndex, name, eventIcon, initiative, combat, text,
  }));

export const EVENT_CARDS: readonly EventCardDef[] = [
  ...deck('fp_strategy', FP_STRATEGY), ...deck('fp_character', FP_CHARACTER), ...deck('sh_strategy', SH_STRATEGY), ...deck('sh_character', SH_CHARACTER),
];

export const EVENT_CARD_BY_ID: Record<string, EventCardDef> = Object.fromEntries(EVENT_CARDS.map((c) => [c.id, c]));
