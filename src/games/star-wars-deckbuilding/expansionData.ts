import type { BaseAbilityId, BaseDef, CardAffiliation, CardDef, CardEffectId, CardReward, CardSet, CardTrait, FactionId } from './types';

/**
 * Clone Wars Edition (standalone) and Mandalorian Faction Pack catalogue.
 * Every number and ability below was read from the printed card faces
 * (Steam Workshop scans) and the official rulebooks.
 */

interface UnitSpec {
  id: string;
  name: string;
  aff: CardAffiliation;
  set: CardSet;
  unique?: boolean;
  cost: number;
  atk?: number;
  res?: number;
  force?: number;
  traits: CardTrait[];
  copies: number;
  target?: number;
  reward?: CardReward;
  effect?: CardEffectId;
  text: string;
}

function unit(s: UnitSpec): CardDef {
  return {
    id: s.id,
    name: s.name,
    affiliation: s.aff,
    type: 'unit',
    unique: Boolean(s.unique),
    cost: s.cost,
    attack: s.atk ?? 0,
    resources: s.res ?? 0,
    force: s.force ?? 0,
    traits: s.traits,
    copiesInGalaxy: s.copies,
    targetValue: s.target,
    reward: s.reward,
    effect: s.effect ?? 'none',
    abilityText: s.text,
    set: s.set,
  };
}

interface ShipSpec {
  id: string;
  name: string;
  aff: CardAffiliation;
  set: CardSet;
  cost: number;
  hp: number;
  atk?: number;
  res?: number;
  copies: number;
  effect?: CardEffectId;
  text: string;
}

function ship(s: ShipSpec): CardDef {
  return {
    id: s.id,
    name: s.name,
    affiliation: s.aff,
    type: 'capital-ship',
    unique: false,
    cost: s.cost,
    attack: s.atk ?? 0,
    resources: s.res ?? 0,
    force: 0,
    hp: s.hp,
    traits: [],
    copiesInGalaxy: s.copies,
    effect: s.effect ?? 'none',
    abilityText: s.text,
    set: s.set,
  };
}

const R = {
  res: (n: number): CardReward => ({ resources: n, summary: `Gain ${n} Res` }),
  force: (n: number): CardReward => ({ force: n, summary: `Gain ${n} Force` }),
  resForce: (r: number, f: number): CardReward => ({ resources: r, force: f, summary: `Gain ${r} Res, ${f} Force` }),
  exile1: (): CardReward => ({ exileUpTo: 1, summary: 'Exile 1 card' }),
  exileUpTo2: (): CardReward => ({ exileUpTo: 2, summary: 'Exile up to 2 cards' }),
  exile2: (): CardReward => ({ exileExactly: 2, summary: 'Exile 2 cards' }),
  free: (): CardReward => ({ freeFactionPurchase: true, summary: 'Free faction card' }),
};

const CHOOSE_1 = 'Choose: Gain 1 Attack, 1 Resource, or 1 Force.';

export const EXPANSION_CARDS: CardDef[] = [
  // ===================== CLONE WARS: STARTERS =====================
  unit({ id: 'rep-shuttle', name: 'Republic Shuttle', aff: 'republic', set: 'cw', cost: 0, res: 1, traits: ['Transport'], copies: 0, text: 'Starter unit. Provides +1 Resource.' }),
  unit({ id: 'rep-clone-trooper', name: 'Clone Trooper', aff: 'republic', set: 'cw', cost: 0, atk: 2, traits: ['Trooper'], copies: 0, text: 'Starter unit. Provides +2 Attack.' }),
  unit({ id: 'rep-jedi-knight', name: 'Jedi Knight', aff: 'republic', set: 'cw', cost: 0, traits: ['Jedi'], copies: 0, effect: 'choice-inquisitor', text: CHOOSE_1 }),
  unit({ id: 'sep-shuttle', name: 'Separatist Shuttle', aff: 'separatist', set: 'cw', cost: 0, res: 1, traits: ['Transport'], copies: 0, text: 'Starter unit. Provides +1 Resource.' }),
  unit({ id: 'sep-b1-battle-droid', name: 'B1 Battle Droid', aff: 'separatist', set: 'cw', cost: 0, atk: 2, traits: ['Droid', 'Trooper'], copies: 0, text: 'Starter unit. Provides +2 Attack.' }),
  unit({ id: 'sep-dark-side-agent', name: 'Dark Side Agent', aff: 'separatist', set: 'cw', cost: 0, traits: ['Outcast'], copies: 0, effect: 'choice-inquisitor', text: CHOOSE_1 }),
  unit({ id: 'cwn-outer-rim-pilot', name: 'Outer Rim Pilot', aff: 'neutral', set: 'cw', cost: 2, res: 2, traits: [], copies: 0, effect: 'exile-self-for-force-1', text: 'Exile this unit to gain 1 Force.' }),

  // ===================== CLONE WARS: REPUBLIC (30) =====================
  unit({ id: 'rep-v19-torrent', name: 'V-19 Torrent', aff: 'republic', set: 'cw', cost: 1, atk: 2, traits: ['Fighter'], copies: 2, target: 1, reward: R.res(1), effect: 'reveal-top-may-discard', text: 'Reveal the top card of your deck. You may discard it.' }),
  unit({ id: 'rep-at-rt', name: 'AT-RT', aff: 'republic', set: 'cw', cost: 2, atk: 2, traits: ['Trooper'], copies: 2, target: 2, reward: R.exile1(), effect: 'other-trooper-repair-2', text: 'If you have another Trooper in play, repair 2 damage from your base.' }),
  unit({ id: 'rep-barc-trooper', name: 'BARC Trooper', aff: 'republic', set: 'cw', cost: 2, res: 2, traits: ['Trooper'], copies: 2, target: 2, reward: R.exile1(), effect: 'other-trooper-atk-2', text: 'While you have another Trooper in play, this unit gains 2 Attack.' }),
  unit({ id: 'rep-aayla-secura', name: 'Aayla Secura', aff: 'republic', set: 'cw', unique: true, cost: 3, atk: 2, force: 1, traits: ['Jedi'], copies: 1, target: 3, reward: R.force(2), effect: 'aura-force-troopers-atk-1', text: 'While Aayla Secura is in play and the Force is with you, each of your Trooper units gains 1 Attack.' }),
  unit({ id: 'rep-arc-trooper', name: 'ARC Trooper', aff: 'republic', set: 'cw', cost: 3, atk: 3, traits: ['Trooper'], copies: 3, target: 3, reward: R.res(3), effect: 'jedi-or-trooper-deal-2', text: "If you have a Jedi or another Trooper in play, deal 2 damage to your opponent's base." }),
  unit({ id: 'rep-captain-rex', name: 'Captain Rex', aff: 'republic', set: 'cw', unique: true, cost: 3, res: 2, traits: ['Trooper'], copies: 1, target: 3, reward: R.force(2), effect: 'rex-unique-atk', text: 'Captain Rex gains 1 Attack for each unique unit in play and in the galaxy row.' }),
  unit({ id: 'rep-delta-7b', name: 'Delta-7B', aff: 'republic', set: 'cw', cost: 3, atk: 3, traits: ['Jedi', 'Fighter'], copies: 2, target: 3, reward: R.force(2), effect: 'reveal-top-jedi-draw-else-discard', text: 'Reveal the top card of your deck. If it is a Jedi, you may draw it. If it is not, you may discard it.' }),
  unit({ id: 'rep-ahsoka-tano', name: 'Ahsoka Tano', aff: 'republic', set: 'cw', unique: true, cost: 4, atk: 3, force: 1, traits: ['Jedi'], copies: 1, target: 4, reward: R.force(3), effect: 'ahsoka-reveal-swap', text: 'Reveal the top card of your deck. If the Force is with you, you may swap it with a card from your discard pile.' }),
  unit({ id: 'rep-arc-170', name: 'ARC-170', aff: 'republic', set: 'cw', cost: 4, atk: 4, traits: ['Fighter'], copies: 2, target: 4, reward: R.exileUpTo2(), effect: 'reveal-top-fighter-trooper-atk-2', text: 'Reveal the top card of your deck. If it is a Fighter or a Trooper, this unit gains 2 Attack.' }),
  unit({ id: 'rep-commander-cody', name: 'Clone Commander Cody', aff: 'republic', set: 'cw', unique: true, cost: 4, atk: 2, res: 2, traits: ['Trooper'], copies: 1, target: 4, reward: R.force(3), effect: 'cody-trooper-top', text: 'Place a Trooper from your discard pile on top of your deck. If the Force is with you, add it to your hand instead.' }),
  unit({ id: 'rep-laat-gunship', name: 'LAAT Gunship', aff: 'republic', set: 'cw', cost: 4, res: 4, traits: ['Transport'], copies: 2, target: 4, reward: R.res(4), effect: 'reveal-top-jedi-trooper-draw', text: 'Reveal the top card of your deck. If it is a Jedi or Trooper, you may draw it.' }),
  unit({ id: 'rep-anakin-skywalker', name: 'Anakin Skywalker', aff: 'republic', set: 'cw', unique: true, cost: 5, atk: 4, force: 1, traits: ['Jedi'], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'while-force-atk-3', text: 'While the Force is with you, Anakin Skywalker gains 3 Attack.' }),
  unit({ id: 'rep-padme-amidala', name: 'Padmé Amidala', aff: 'republic', set: 'cw', unique: true, cost: 5, atk: 3, res: 2, traits: ['Officer'], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'padme-draw', text: 'Draw 1 card (2 cards instead if your base is Naboo).' }),
  unit({ id: 'rep-at-te', name: 'AT-TE', aff: 'republic', set: 'cw', cost: 6, atk: 6, traits: ['Vehicle'], copies: 1, target: 9, reward: R.free(), effect: 'unit-to-deck-top', text: 'Place another unit you have in play on top of your deck.' }),
  unit({ id: 'rep-obi-wan-kenobi', name: 'Obi-Wan Kenobi', aff: 'republic', set: 'cw', unique: true, cost: 6, atk: 4, force: 2, traits: ['Jedi'], copies: 1, target: 9, reward: R.resForce(3, 3), effect: 'obi-wan-reveal', text: 'When you reveal Obi-Wan Kenobi from the top of your deck, add him to your hand and reveal the next card instead.' }),
  unit({ id: 'rep-mace-windu', name: 'Mace Windu', aff: 'republic', set: 'cw', unique: true, cost: 8, atk: 6, force: 2, traits: ['Jedi'], copies: 1, target: 8, reward: R.resForce(4, 4), effect: 'mace-reveal-atk', text: 'Reveal the top card of your deck. If the Force is with you, Mace Windu gains Attack equal to the cost of that card (to a maximum of +5 Attack).' }),
  ship({ id: 'rep-consular-cruiser', name: 'Consular-class Cruiser', aff: 'republic', set: 'cw', cost: 2, hp: 2, res: 2, copies: 2, effect: 'consular-swap-top', text: 'Swap a card in your hand with the top card of your deck.' }),
  ship({ id: 'rep-acclamator', name: 'Acclamator-class Ship', aff: 'republic', set: 'cw', cost: 5, hp: 5, res: 3, copies: 2, effect: 'ship-next-buy-to-top', text: 'Place the next card you purchase this turn on top of your deck.' }),
  ship({ id: 'rep-venator', name: 'Venator-class Destroyer', aff: 'republic', set: 'cw', cost: 7, hp: 7, atk: 3, copies: 2, effect: 'while-in-play-fighters-atk-1', text: 'While Venator-class Destroyer is in play, each of your Fighter units gains 1 Attack.' }),

  // ===================== CLONE WARS: SEPARATISTS (30) =====================
  unit({ id: 'sep-b2-battle-droid', name: 'B2 Battle Droid', aff: 'separatist', set: 'cw', cost: 1, atk: 2, traits: ['Droid', 'Trooper'], copies: 3, target: 1, reward: R.res(1), effect: 'exile-sep-row-draw-1', text: 'Exile a Separatist card from the galaxy row. If you do, draw 1 card.' }),
  unit({ id: 'sep-nute-gunray', name: 'Nute Gunray', aff: 'separatist', set: 'cw', unique: true, cost: 2, res: 2, traits: ['Officer'], copies: 1, target: 2, reward: R.force(1), effect: 'nute-row-replace', text: 'The next time a card leaves the galaxy row this turn, replace it with a non-starter card from your exile pile.' }),
  unit({ id: 'sep-stap', name: 'STAP', aff: 'separatist', set: 'cw', cost: 2, res: 2, traits: ['Droid'], copies: 2, target: 2, reward: R.exile1(), effect: 'stap-row-force-1', text: 'If there are more enemy cards than Separatist cards in the galaxy row, gain 1 Force.' }),
  unit({ id: 'sep-droideka', name: 'Droideka', aff: 'separatist', set: 'cw', cost: 3, atk: 3, traits: ['Droid'], copies: 2, target: 3, reward: R.force(2), effect: 'exiled-this-turn-atk-2', text: 'If you exiled at least 1 card this turn, this unit gains 2 Attack.' }),
  unit({ id: 'sep-tri-fighter', name: 'Tri-Fighter', aff: 'separatist', set: 'cw', cost: 3, atk: 3, traits: ['Droid', 'Fighter'], copies: 2, target: 3, reward: R.res(3), effect: 'exile-sep-row-ship-dmg-3', text: 'Exile a Separatist card from the galaxy row. If you do, you may deal 3 damage to a capital ship your opponent has in play.' }),
  unit({ id: 'sep-wat-tambor', name: 'Wat Tambor', aff: 'separatist', set: 'cw', unique: true, cost: 3, res: 2, force: 1, traits: ['Officer'], copies: 1, target: 3, reward: R.force(2), effect: 'wat-tambor-neutral-swap', text: 'Discard 1 neutral card from the galaxy row. If the Force is with you, you may replace it with a Separatist card from the galaxy discard pile.' }),
  unit({ id: 'sep-magnaguard', name: 'Magnaguard', aff: 'separatist', set: 'cw', cost: 4, atk: 3, force: 1, traits: ['Droid', 'Trooper'], copies: 2, target: 4, reward: R.force(3), effect: 'aura-unique-atk', text: 'While Magnaguard is in play, each of your unique units gains 1 Attack (2 Attack instead if the Force is with you).' }),
  unit({ id: 'sep-mtt', name: 'MTT', aff: 'separatist', set: 'cw', cost: 4, atk: 1, res: 3, traits: ['Vehicle'], copies: 2, target: 4, reward: R.res(4), effect: 'next-droid-to-top', text: 'Place the next Droid you purchase this turn on top of your deck.' }),
  unit({ id: 'sep-aat', name: 'AAT', aff: 'separatist', set: 'cw', cost: 5, atk: 5, traits: ['Vehicle'], copies: 1, target: 5, reward: R.exileUpTo2(), effect: 'exile-sep-row-force-2', text: 'Exile a Separatist card from the galaxy row. If you do, gain 2 Force.' }),
  unit({ id: 'sep-admiral-trench', name: 'Admiral Trench', aff: 'separatist', set: 'cw', unique: true, cost: 5, atk: 3, res: 2, traits: ['Officer'], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'trench-draw', text: 'Draw 1 card (2 cards instead if you had a capital ship in play at the start of your turn).' }),
  unit({ id: 'sep-general-grievous', name: 'General Grievous', aff: 'separatist', set: 'cw', unique: true, cost: 5, atk: 5, traits: ['Officer'], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'grievous-double-reward', text: "When General Grievous defeats a target in the galaxy row, exile a Droid from your hand. If you do, receive that target's reward a second time." }),
  unit({ id: 'sep-asajj-ventress', name: 'Asajj Ventress', aff: 'separatist', set: 'cw', unique: true, cost: 7, atk: 5, force: 2, traits: ['Scoundrel'], copies: 1, target: 7, reward: R.free(), effect: 'ventress-clear-neutrals', text: 'Discard each neutral unit from the galaxy row (and 1 enemy unit if the Force is with you).' }),
  unit({ id: 'sep-count-dooku', name: 'Count Dooku', aff: 'separatist', set: 'cw', unique: true, cost: 8, atk: 6, force: 2, traits: ['Sith'], copies: 1, target: 8, reward: R.resForce(4, 4), effect: 'dooku-exile-swap', text: 'If the Force is with you, swap a unit in the galaxy row with a non-starter card from your exile pile.' }),
  unit({ id: 'sep-vulture-droid', name: 'Vulture Droid', aff: 'separatist', set: 'cw', cost: 2, atk: 2, traits: ['Droid', 'Fighter'], copies: 3, target: 2, reward: R.exile1(), effect: 'vulture-droid', text: 'When you purchase this unit, add it to your hand. After this unit attacks, you must exile this card.' }),
  ship({ id: 'sep-munificent', name: 'Munificent-class Frigate', aff: 'separatist', set: 'cw', cost: 3, hp: 3, atk: 1, res: 1, copies: 2, effect: 'exile-sep-row-repair-2', text: 'Exile a Separatist card from the galaxy row. If you do, repair 2 damage from your base.' }),
  ship({ id: 'sep-droid-control-ship', name: 'Droid Control Ship', aff: 'separatist', set: 'cw', cost: 4, hp: 4, res: 2, copies: 3, effect: 'buy-droid-from-exile', text: 'Purchase a Droid from your exile pile as if it were in the galaxy row.' }),
  ship({ id: 'sep-dreadnought', name: 'Separatist Dreadnought', aff: 'separatist', set: 'cw', cost: 6, hp: 5, atk: 4, copies: 2, text: 'No ability.' }),

  // ===================== CLONE WARS: NEUTRAL (30) =====================
  unit({ id: 'cwn-jar-jar-binks', name: 'Jar Jar Binks', aff: 'neutral', set: 'cw', unique: true, cost: 0, traits: ['Outcast'], copies: 1, effect: 'jar-jar', text: "When you purchase or play Jar Jar Binks, you may spend 2 Resources to gain 1 Force and place him in your opponent's discard pile." }),
  unit({ id: 'cwn-protocol-droid', name: 'Protocol Droid', aff: 'neutral', set: 'cw', cost: 1, res: 2, traits: ['Droid'], copies: 2, effect: 'protocol-droid-dig', text: 'Exile this card to discard cards from the top of the galaxy deck until you discard a card of your faction. Swap that card with a neutral unit in the galaxy row.' }),
  unit({ id: 'cwn-weequay-pirate', name: 'Weequay Pirate', aff: 'neutral', set: 'cw', cost: 1, atk: 2, traits: ['Trooper'], copies: 2, effect: 'other-neutral-draw-1', text: 'If you have another neutral card in play, draw 1 card.' }),
  unit({ id: 'cwn-aurra-sing', name: 'Aurra Sing', aff: 'neutral', set: 'cw', unique: true, cost: 2, atk: 1, force: 1, traits: ['Bounty Hunter'], copies: 1, effect: 'bh-in-row-atk-2', text: 'While there is a Bounty Hunter in the galaxy row, Aurra Sing gains 2 Attack.' }),
  unit({ id: 'cwn-underworld-contact', name: 'Underworld Contact', aff: 'neutral', set: 'cw', cost: 2, res: 1, force: 1, traits: ['Scoundrel'], copies: 2, effect: 'force-next-neutral-discount-2', text: 'If the Force is with you, spend 2 fewer Resources on the next neutral card you purchase.' }),
  unit({ id: 'cwn-hutt-fighter', name: 'Hutt Fighter', aff: 'neutral', set: 'cw', cost: 3, res: 3, traits: ['Fighter'], copies: 2, effect: 'spend-2-atk-2', text: 'Spend 2 Resources to have this unit gain 2 Attack.' }),
  unit({ id: 'cwn-latts-razzi', name: 'Latts Razzi', aff: 'neutral', set: 'cw', unique: true, cost: 3, atk: 3, traits: ['Bounty Hunter'], copies: 1, effect: 'latts-razzi-bounty', text: 'When Latts Razzi defeats a target in the galaxy row, gain 1 Resource for each Bounty Hunter in play and in the galaxy row.' }),
  unit({ id: 'cwn-super-commando', name: 'Super Commando', aff: 'neutral', set: 'cw', cost: 3, atk: 3, traits: ['Trooper'], copies: 2, effect: 'super-commando', text: 'When you purchase this unit, add him to your hand (and you may exile 1 card from your hand or discard pile if the Force is with you).' }),
  unit({ id: 'cwn-zam-wesell', name: 'Zam Wesell', aff: 'neutral', set: 'cw', unique: true, cost: 3, traits: ['Bounty Hunter'], copies: 1, effect: 'choice-lobot', text: 'When you play Zam Wesell, choose: She gains 2 Attack, 2 Resources, or 2 Force this turn.' }),
  unit({ id: 'cwn-assassin-droid', name: 'Assassin Droid', aff: 'neutral', set: 'cw', cost: 4, atk: 4, traits: ['Bounty Hunter', 'Droid'], copies: 2, effect: 'assassin-neutral-attack', text: "This unit can attack a neutral unit in the galaxy row using that unit's cost as its target value. If you defeat that unit, gain Resources equal to its cost. You can commit other units to this attack." }),
  unit({ id: 'cwn-embo', name: 'Embo', aff: 'neutral', set: 'cw', unique: true, cost: 4, atk: 2, res: 2, traits: ['Bounty Hunter'], copies: 1, effect: 'embo-neutral-atk', text: 'Embo gains 1 Attack for each other neutral card you have in play (to a maximum of +6 Attack).' }),
  unit({ id: 'cwn-gauntlet-starfighter', name: 'Gauntlet Starfighter', aff: 'neutral', set: 'cw', cost: 4, res: 4, traits: ['Transport'], copies: 2, effect: 'exile-self-buy-discard-to-hand', text: 'Exile this unit to purchase a card from the galaxy discard pile as if it were in the galaxy row and add that card to your hand.' }),
  unit({ id: 'cwn-jango-fett', name: 'Jango Fett', aff: 'neutral', set: 'cw', unique: true, cost: 5, atk: 5, traits: ['Bounty Hunter'], copies: 1, effect: 'on-defeat-row-draw-1', text: 'When Jango Fett defeats a target in the galaxy row, draw 1 card.' }),
  unit({ id: 'cwn-cad-bane', name: 'Cad Bane', aff: 'neutral', set: 'cw', unique: true, cost: 6, atk: 4, res: 2, traits: ['Bounty Hunter'], copies: 1, effect: 'cad-bane-choose', text: 'If you have at least 3 neutral cards in play, choose: Destroy a capital ship your opponent has in play, or exile 1 card from your hand or discard pile.' }),
  unit({ id: 'cwn-fetts-firespray', name: "Fett's Firespray", aff: 'neutral', set: 'cw', unique: true, cost: 7, atk: 4, res: 3, traits: ['Transport'], copies: 1, effect: 'firespray-recover-neutral', text: 'Add a neutral unit from your discard pile to your hand. If it is a Bounty Hunter, that unit gains 2 Attack while attacking a target in the galaxy row this turn.' }),
  unit({ id: 'cwn-hondo-ohnaka', name: 'Hondo Ohnaka', aff: 'neutral', set: 'cw', unique: true, cost: 8, atk: 4, res: 4, traits: ['Scoundrel'], copies: 1, effect: 'hondo-big-buy-draw', text: 'When you purchase a card with a cost of 4 or more, draw 1 card.' }),
  ship({ id: 'cwn-aurore-freighter', name: 'Aurore-class Freighter', aff: 'neutral', set: 'cw', cost: 3, hp: 3, res: 2, copies: 2, effect: 'aurore-defeated-exile', text: 'When this card is defeated, each player may exile 1 card from their hand or discard pile.' }),
  ship({ id: 'cwn-space-yacht', name: 'Space Yacht', aff: 'neutral', set: 'cw', cost: 4, hp: 4, res: 2, copies: 3, text: 'No ability.' }),
  ship({ id: 'cwn-dreadnought-cruiser', name: 'Dreadnought-class Cruiser', aff: 'neutral', set: 'cw', cost: 5, hp: 5, atk: 2, copies: 2, effect: 'aura-neutral-units-atk-1', text: 'While Dreadnought-class Cruiser is in play, each of your neutral units gains 1 Attack.' }),

  // ===================== MANDALORIAN FACTION PACK =====================
  unit({ id: 'man-shuttle', name: 'Mandalorian Shuttle', aff: 'mandalorian', set: 'mando', cost: 0, res: 1, traits: ['Transport'], copies: 0, text: 'Starter unit. Provides +1 Resource.' }),
  unit({ id: 'man-soldier', name: 'Mandalorian Soldier', aff: 'mandalorian', set: 'mando', cost: 0, atk: 2, traits: ['Trooper'], copies: 0, text: 'Starter unit. Provides +2 Attack.' }),
  unit({ id: 'man-child-of-the-watch', name: 'Child of the Watch', aff: 'mandalorian', set: 'mando', cost: 0, traits: [], copies: 0, effect: 'choice-inquisitor', text: CHOOSE_1 }),
  unit({ id: 'man-foundling', name: 'Foundling', aff: 'mandalorian', set: 'mando', cost: 1, res: 2, traits: [], copies: 2, target: 1, reward: R.res(1), effect: 'foundling-next-to-hand', text: 'Exile this unit to add the next Bounty Hunter or Trooper you purchase this turn to your hand.' }),
  unit({ id: 'man-paz-vizsla', name: 'Paz Vizsla', aff: 'mandalorian', set: 'mando', unique: true, cost: 2, atk: 2, traits: ['Trooper'], copies: 1, target: 2, reward: R.force(1), effect: 'paz-spend-atk', text: 'Spend up to 3 Resources. Paz Vizsla gains 1 Attack for each Resource spent this way.' }),
  unit({ id: 'man-balutar-swoop-rider', name: 'Balutar Swoop Rider', aff: 'mandalorian', set: 'mando', cost: 2, res: 2, traits: ['Trooper'], copies: 2, target: 2, reward: R.exile1(), effect: 'swoop-buy-neutralize', text: 'When you purchase a card, move the Force marker 1 space toward neutral.' }),
  unit({ id: 'man-clan-kryze-commando', name: 'Clan Kryze Commando', aff: 'mandalorian', set: 'mando', cost: 2, atk: 2, traits: ['Trooper'], copies: 2, target: 2, reward: R.exile1(), effect: 'neutral-deal-2', text: "If the Force marker is on the neutral space, deal 2 damage to your opponent's base." }),
  unit({ id: 'man-survivor-langskib', name: 'Survivor Langskib', aff: 'mandalorian', set: 'mando', cost: 3, traits: ['Vehicle'], copies: 2, target: 3, reward: R.res(3), effect: 'langskib-choose', text: 'Choose: Move the Force marker to the neutral space, or gain 3 Resources.' }),
  unit({ id: 'man-mandalorian-hunter', name: 'Mandalorian Hunter', aff: 'mandalorian', set: 'mando', cost: 3, atk: 3, traits: ['Bounty Hunter'], copies: 2, target: 3, reward: R.force(2), effect: 'hunter-neutralize-atk', text: 'If the Force is with you, move the Force marker to the neutral space. This unit gains 1 Attack for each space the Force marker moved this way.' }),
  unit({ id: 'man-axe-woves', name: 'Axe Woves', aff: 'mandalorian', set: 'mando', unique: true, cost: 3, atk: 3, traits: ['Trooper'], copies: 1, target: 3, reward: R.force(2), effect: 'axe-woves-neutralize', text: 'Place Axe Woves on top of the galaxy deck to move the Force marker to the neutral space.' }),
  unit({ id: 'man-protectorate-fighter', name: 'Protectorate Fighter', aff: 'mandalorian', set: 'mando', cost: 4, atk: 4, traits: ['Fighter'], copies: 2, target: 4, reward: R.res(4), effect: 'protectorate-fighter', text: 'When you purchase this unit, add it to your hand (and draw 1 card if the Force marker is on the neutral space).' }),
  unit({ id: 'man-hijacker', name: 'Mandalorian Hijacker', aff: 'mandalorian', set: 'mando', cost: 4, atk: 4, traits: ['Trooper'], copies: 2, target: 4, reward: R.force(3), effect: 'hijacker-ship-attack', text: 'This unit can attack a capital ship in the galaxy row. If you destroy it, exile this unit to purchase that ship for free and add it to your hand.' }),
  unit({ id: 'man-koska-reeves', name: 'Koska Reeves', aff: 'mandalorian', set: 'mando', unique: true, cost: 4, atk: 4, traits: ['Trooper'], copies: 1, target: 4, reward: R.force(3), effect: 'koska-neutral-attack', text: "Koska Reeves can attack a neutral unit in the galaxy row using that unit's cost as its target value. If you defeat that unit, gain Resources equal to its cost." }),
  unit({ id: 'man-grogu', name: 'Grogu', aff: 'mandalorian', set: 'mando', unique: true, cost: 5, atk: 3, force: 2, traits: [], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'grogu-draw', text: 'Draw 1 card (2 cards instead if you have The Mandalorian in play).' }),
  unit({ id: 'man-the-mandalorian', name: 'The Mandalorian', aff: 'mandalorian', set: 'mando', unique: true, cost: 5, atk: 5, traits: ['Bounty Hunter'], copies: 1, target: 5, reward: R.resForce(3, 2), effect: 'mando-bounty-discard', text: 'When The Mandalorian defeats a target in the galaxy row, choose a card in your discard pile. Place that card on top of your deck or exile it.' }),
  unit({ id: 'man-gauntlet-dropship', name: 'Gauntlet Dropship', aff: 'mandalorian', set: 'mando', cost: 5, atk: 3, res: 2, traits: ['Transport'], copies: 2, target: 5, reward: R.exile2(), effect: 'dropship-reveal-5', text: 'Reveal the top 5 cards of your deck. Add a revealed Trooper to your hand.' }),
  unit({ id: 'man-the-armorer', name: 'The Armorer', aff: 'mandalorian', set: 'mando', unique: true, cost: 6, atk: 3, res: 3, traits: ['Trooper'], copies: 1, target: 9, reward: R.resForce(3, 3), effect: 'armorer-repair', text: 'Repair 3 damage from your base (5 damage instead if the Force marker is on the neutral space).' }),
  unit({ id: 'man-dins-starfighter', name: "Din's Starfighter", aff: 'mandalorian', set: 'mando', unique: true, cost: 6, atk: 6, traits: ['Fighter'], copies: 1, target: 9, reward: R.resForce(3, 3), effect: 'neutral-destroy-ship', text: 'If the Force marker is on the neutral space, destroy a capital ship your opponent has in play.' }),
  unit({ id: 'man-razorcrest', name: 'Razorcrest', aff: 'mandalorian', set: 'mando', unique: true, cost: 7, atk: 4, res: 3, traits: ['Transport'], copies: 1, target: 7, reward: R.free(), effect: 'next-bh-trooper-to-hand', text: 'Add the next Bounty Hunter or Trooper you purchase this turn to your hand.' }),
  unit({ id: 'man-bo-katan', name: 'Bo-Katan', aff: 'mandalorian', set: 'mando', unique: true, cost: 8, atk: 6, res: 2, traits: ['Trooper'], copies: 1, target: 8, reward: R.resForce(4, 4), effect: 'bo-katan-recover', text: 'If the Force marker is on the neutral space, add a Mandalorian card in your discard pile to your hand.' }),
  ship({ id: 'man-arquitens', name: 'Arquitens Command Cruiser', aff: 'mandalorian', set: 'mando', cost: 5, hp: 5, atk: 1, res: 2, copies: 2, effect: 'aura-troopers-atk-1', text: 'While Arquitens Command Cruiser is in play, each of your Trooper units gains 1 Attack.' }),
  ship({ id: 'man-captured-gozanti', name: 'Captured Gozanti Cruiser', aff: 'mandalorian', set: 'mando', cost: 3, hp: 3, res: 2, copies: 3, effect: 'neutral-draw-1', text: 'If the Force marker is on the neutral space, draw 1 card.' }),
];

interface BaseSpec {
  id: string;
  name: string;
  faction: FactionId;
  hp: number;
  start?: boolean;
  beginner?: boolean;
  ability?: BaseAbilityId;
  text: string;
  colors: [string, string];
}

function base(s: BaseSpec): BaseDef {
  return {
    id: s.id,
    name: s.name,
    faction: s.faction,
    hp: s.hp,
    isStarting: Boolean(s.start),
    isStarterPool: Boolean(s.start || s.beginner),
    abilityId: s.ability ?? 'none',
    abilityText: s.text,
    planetColor: s.colors[0],
    planetSecondary: s.colors[1],
  };
}

const FREE_HAND = (aff: string) =>
  `purchase a ${aff} or neutral card from the galaxy row for free and add it to your hand.`;

export const EXPANSION_BASES: BaseDef[] = [
  // Republic
  base({ id: 'base-rep-rishi', name: 'Rishi', faction: 'republic', hp: 8, start: true, text: 'Starting Base. No special ability.', colors: ['#78716c', '#e7e5e4'] }),
  base({ id: 'base-rep-anaxes', name: 'Anaxes', faction: 'republic', hp: 10, beginner: true, ability: 'reveal-free-own-or-neutral-hand', text: `When you reveal Anaxes, ${FREE_HAND('Republic')}`, colors: ['#9a3412', '#fdba74'] }),
  base({ id: 'base-rep-christophsis', name: 'Christophsis', faction: 'republic', hp: 14, ability: 'christophsis', text: 'When you reveal Christophsis, deal 4 damage to it. When you play a Transport, repair 1 damage from this base.', colors: ['#7c3aed', '#ddd6fe'] }),
  base({ id: 'base-rep-coruscant', name: 'Coruscant', faction: 'republic', hp: 16, beginner: true, ability: 'turn-start-reveal-may-discard', text: 'When your turn begins, reveal the top card of your deck. You may discard that card.', colors: ['#b45309', '#fde68a'] }),
  base({ id: 'base-rep-ilum', name: 'Ilum', faction: 'republic', hp: 14, ability: 'reveal-force-4', text: 'When you reveal Ilum, gain 4 Force.', colors: ['#64748b', '#f1f5f9'] }),
  base({ id: 'base-rep-kamino', name: 'Kamino', faction: 'republic', hp: 14, beginner: true, ability: 'kamino-trooper-recover', text: 'When you play a Trooper for the first time each turn, add a Trooper from your discard pile to your hand.', colors: ['#0e7490', '#a5f3fc'] }),
  base({ id: 'base-rep-kashyyyk', name: 'Kashyyyk', faction: 'republic', hp: 12, ability: 'reveal-exile-3', text: 'When you reveal Kashyyyk, exile up to 3 cards from your hand or discard pile.', colors: ['#166534', '#86efac'] }),
  base({ id: 'base-rep-naboo', name: 'Naboo', faction: 'republic', hp: 12, ability: 'naboo-ship-hp-2', text: 'While Naboo is your base, each of your capital ships gains 2 hit points.', colors: ['#15803d', '#bbf7d0'] }),
  base({ id: 'base-rep-rodia', name: 'Rodia', faction: 'republic', hp: 14, ability: 'neutral-play-draw-1', text: 'When you play a neutral card for the first time each turn, draw 1 card.', colors: ['#3f6212', '#d9f99d'] }),
  base({ id: 'base-rep-ryloth', name: 'Ryloth', faction: 'republic', hp: 16, beginner: true, ability: 'ryloth-reveal', text: 'When you reveal Ryloth, exile 1 enemy card from the galaxy row and place 1 card from your discard pile on top of your deck.', colors: ['#a16207', '#fef08a'] }),
  // Separatists
  base({ id: 'base-sep-xorrn', name: 'Xorrn', faction: 'separatist', hp: 8, start: true, text: 'Starting Base. No special ability.', colors: ['#57534e', '#d6d3d1'] }),
  base({ id: 'base-sep-cato-neimoidia', name: 'Cato Neimoidia', faction: 'separatist', hp: 14, ability: 'cato-neimoidia-reveal', text: "When you reveal Cato Neimoidia, discard 1 enemy card from the galaxy row. Replace it with a different enemy card from the galaxy discard pile and gain Resources equal to the latter card's cost.", colors: ['#4d7c0f', '#ecfccb'] }),
  base({ id: 'base-sep-dac', name: 'Dac', faction: 'separatist', hp: 10, beginner: true, ability: 'reveal-free-own-or-neutral-hand', text: `When you reveal Dac, ${FREE_HAND('Separatist')}`, colors: ['#1d4ed8', '#bfdbfe'] }),
  base({ id: 'base-sep-felucia', name: 'Felucia', faction: 'separatist', hp: 14, beginner: true, ability: 'felucia-droid-atk-1', text: 'While Felucia is your base, each of your Droid units gains 1 Attack.', colors: ['#be185d', '#fbcfe8'] }),
  base({ id: 'base-sep-geonosis', name: 'Geonosis', faction: 'separatist', hp: 16, beginner: true, ability: 'geonosis-droid-buyback', text: 'Spend Resources equal to the cost of a Droid in your discard pile to add that card to your hand.', colors: ['#c2410c', '#fed7aa'] }),
  base({ id: 'base-sep-lola-sayu', name: 'Lola Sayu', faction: 'separatist', hp: 14, ability: 'lola-sayu-reveal', text: "When you reveal Lola Sayu, place 1 card from your opponent's discard pile facedown under this base. When this base is destroyed, return that card to your opponent's discard pile.", colors: ['#334155', '#cbd5e1'] }),
  base({ id: 'base-sep-mustafar', name: 'Mustafar', faction: 'separatist', hp: 14, ability: 'neutral-play-draw-1', text: 'When you play a neutral card for the first time each turn, draw 1 card.', colors: ['#b91c1c', '#fca5a5'] }),
  base({ id: 'base-sep-mygeeto', name: 'Mygeeto', faction: 'separatist', hp: 18, beginner: true, ability: 'mygeeto-keep-resources', text: 'While Mygeeto is your base, you do not return unspent Resources to the supply at the end of your turn.', colors: ['#0369a1', '#e0f2fe'] }),
  base({ id: 'base-sep-onderon', name: 'Onderon', faction: 'separatist', hp: 12, ability: 'reveal-exile-3', text: 'When you reveal Onderon, exile up to 3 cards from your hand or discard pile.', colors: ['#14532d', '#a7f3d0'] }),
  base({ id: 'base-sep-serenno', name: 'Serenno', faction: 'separatist', hp: 14, ability: 'reveal-force-4', text: 'When you reveal Serenno, gain 4 Force.', colors: ['#7f1d1d', '#fecaca'] }),
  // Mandalorians
  base({ id: 'base-man-concord-dawn', name: 'Concord Dawn', faction: 'mandalorian', hp: 8, start: true, text: 'Starting Base. No special ability.', colors: ['#6b7280', '#e5e7eb'] }),
  base({ id: 'base-man-mandalore', name: 'Mandalore', faction: 'mandalorian', hp: 10, beginner: true, ability: 'reveal-free-own-or-neutral-hand', text: `When you reveal Mandalore, ${FREE_HAND('Mandalorian')}`, colors: ['#a8a29e', '#f5f5f4'] }),
  base({ id: 'base-man-nevarro', name: 'Nevarro', faction: 'mandalorian', hp: 14, beginner: true, ability: 'nevarro-defeat-draw-1', text: 'When you defeat a target in the galaxy row, draw 1 card.', colors: ['#44403c', '#fb923c'] }),
  base({ id: 'base-man-arvala-vii', name: 'Arvala-VII', faction: 'mandalorian', hp: 16, beginner: true, ability: 'arvala-turn-start', text: 'When your turn begins, if the Force marker is on the neutral space, gain 1 Resource. If it is not, move the Force marker 1 space toward neutral.', colors: ['#a16207', '#fde68a'] }),
  base({ id: 'base-man-tatooine', name: 'Tatooine', faction: 'mandalorian', hp: 14, ability: 'neutral-play-draw-1', text: 'When you play a neutral card for the first time each turn, draw 1 card.', colors: ['#ca8a04', '#fef3c7'] }),
  base({ id: 'base-man-trask', name: 'Trask', faction: 'mandalorian', hp: 14, beginner: true, ability: 'trask-reveal', text: 'When you reveal Trask, choose a capital ship in the galaxy row. You can use your units to attack that ship this turn. If you destroy it, purchase it for free and add it to your hand.', colors: ['#1e3a8a', '#93c5fd'] }),
  base({ id: 'base-man-tython', name: 'Tython', faction: 'mandalorian', hp: 14, ability: 'tython-reveal-neutralize', text: 'When you reveal Tython, move the Force marker to the neutral space.', colors: ['#3f6212', '#ecfccb'] }),
  base({ id: 'base-man-concordia', name: 'Concordia', faction: 'mandalorian', hp: 12, ability: 'reveal-exile-3', text: 'When you reveal Concordia, exile up to 3 cards from your hand or discard pile.', colors: ['#525252', '#d4d4d4'] }),
  base({ id: 'base-man-kalevala', name: 'Kalevala', faction: 'mandalorian', hp: 18, ability: 'kalevala-trooper-repair-1', text: 'When you play a Trooper, repair 1 damage from this base.', colors: ['#0f766e', '#99f6e4'] }),
  base({ id: 'base-man-glavis-ringworld', name: 'Glavis Ringworld', faction: 'mandalorian', hp: 16, ability: 'glavis-mando-discount-1', text: 'While Glavis Ringworld is your base, spend 1 fewer Resource on the first Mandalorian card you purchase each turn.', colors: ['#6d28d9', '#c4b5fd'] }),
];

/** Starting bases and starter decks per faction. */
export const FACTION_STARTING_BASE: Record<FactionId, string> = {
  empire: 'base-lothal',
  rebel: 'base-dantooine',
  republic: 'base-rep-rishi',
  separatist: 'base-sep-xorrn',
  mandalorian: 'base-man-concord-dawn',
};

export const FACTION_STARTERS: Record<FactionId, [string, string, string]> = {
  empire: ['emp-shuttle', 'emp-stormtrooper', 'emp-inquisitor'],
  rebel: ['reb-shuttle', 'reb-trooper', 'reb-guardian'],
  republic: ['rep-shuttle', 'rep-clone-trooper', 'rep-jedi-knight'],
  separatist: ['sep-shuttle', 'sep-b1-battle-droid', 'sep-dark-side-agent'],
  mandalorian: ['man-shuttle', 'man-soldier', 'man-child-of-the-watch'],
};

export const FACTION_LABEL: Record<FactionId, { short: string; long: string; plural: string }> = {
  empire: { short: 'Empire', long: 'Galactic Empire', plural: 'Empire' },
  rebel: { short: 'Rebel', long: 'Rebel Alliance', plural: 'Rebels' },
  republic: { short: 'Republic', long: 'Galactic Republic', plural: 'Republic' },
  separatist: { short: 'Separatist', long: 'Separatist Alliance', plural: 'Separatists' },
  mandalorian: { short: 'Mandalorian', long: 'Mandalorian Faction', plural: 'Mandalorians' },
};

/** Card used as each faction's portrait in setup screens. */
export const FACTION_HERO: Record<FactionId, string> = {
  empire: 'emp-darth-vader',
  rebel: 'reb-luke',
  republic: 'rep-obi-wan-kenobi',
  separatist: 'sep-count-dooku',
  mandalorian: 'man-the-mandalorian',
};
