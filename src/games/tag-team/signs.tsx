import React from 'react';
import { DRAGON_MAX_SCALES, FIGHTERS } from './fighters';
import { BEAR_RAGE, greenKnightTempPower, percevalCardsPlayed } from './tagTeamEngine';
import { TT_CUTOUT_ASSETS } from './ttCutoutAssets';
import type { FighterRuntimeState, TagTeamPlayerState } from './types';

/*
 * One entry for every sign on the cards and every token at the table: it has the same name and the same picture
 * wherever it comes up.
 */

const { tokens } = TT_CUTOUT_ASSETS;

export interface Sign {
  name: string;
  text: string;
  /** A picture of its own, a letter-like picture, or a piece of a printed card: file, middle and half the width in its 360 x 555 pixels. */
  image?: string;
  emoji?: string;
  cut?: [card: string, x: number, y: number, half: number];
  /** Only with Arthur's Legacy. */
  legacy?: boolean;
}

export const CARD_SIGNS = {
  attack: { name: 'Attack', cut: ['the-dragon_tail-slash', 180, 330, 34], text: 'Takes as much health as the attacker has Power. It hits the fighter whose card is turned over on the other side.' },
  block: { name: 'Block', cut: ['milady_so-predictable', 180, 323, 35], text: 'Stops all attacks of the other team in this turn. Direct damage still gets through.' },
  heal: { name: 'Heal', cut: ['maman-brijit_sacrifice-of-love', 249, 388, 36], text: 'Gives health back, up to the top of the health track. What is lost and what is healed in one turn is counted together.' },
  power: { name: 'Power', image: tokens.powerCube, text: 'The purple cubes: how hard this fighter hits. Power that somebody gets or loses in a turn counts from the next turn on.' },
  success: { name: 'If it works', cut: ['the-dragon_tail-slash', 142, 416, 20], text: 'This happens only if the attack was not blocked, or if the shield has stopped an attack.' },
  direct: { name: 'Direct damage', cut: ['merlin_dark-ritual', 140, 327, 35], text: 'Takes exactly this much health. No shield stops it.' },
  partner: { name: 'Your other fighter', cut: ['excalibur_unstable-aura', 216, 308, 32], text: 'The blue figure is the partner: the fighter of your own team whose card is not turned over now.' },
  other: { name: 'Their other fighter', cut: ['the-wild-bunch_we-aint-here-to-talk', 219, 398, 32], text: 'The yellow figure is the fighter of the other team whose card is not turned over now.' },
  cancel: { name: 'Cancel', cut: ['maman-brijit_the-black-rooster', 180, 404, 48], text: 'The other card does nothing at all.' },
  noBlock: { name: 'Cannot be blocked', cut: ['excalibur_unleashed', 258, 369, 24], text: 'No shield stops this attack.', legacy: true },
  sendBack: { name: 'Deflect', cut: ['excalibur_unstable-aura', 207, 402, 22], text: 'Stops an attack and sends it on. Usually it hits the fighter who attacked.', legacy: true },
} satisfies Record<string, Sign>;

export const TOKEN_SIGNS = {
  golem: { name: 'Golem token', image: tokens.golemShield, text: 'The next attack on the fighter who has it does nothing. Then the token is gone.' },
  sheriff: { name: 'Sheriff token', image: tokens.sheriffStar, text: 'It belongs to the Wild Bunch. Their cards do different things, depending on who has it.' },
  aflame: { name: 'Aflame!', image: tokens.aflame, text: 'Fire from Shango. Each token makes his attacks on this fighter stronger by 1. With five of them the fighter is out at once.' },
  concentration: { name: 'Concentration', image: tokens.concentration, text: 'A token from Wong Fei-Hung. When he needs it again, he attacks this fighter with their own Power.' },
  rage: { name: 'Rage', emoji: '🐾', text: 'With the seventh Rage, Bödvar becomes the Berserker Bear: 3 Power more, and as much health as he has Power, 15 at most.' },
  ships: { name: 'Ships', emoji: '⛵', text: 'Ching Shih’s cards do more with 8 ships, and most with 20.' },
  voice: { name: 'Divine Voice', emoji: '✨', text: 'Joan’s marker goes around four steps: a halo that does nothing, 1 Power for Joan, another halo, 1 Power for her partner.' },
  serpent: { name: 'Serpent', image: tokens.serpentCoin, text: 'Mephisto’s token has a white and a black side. Many of his cards do something else on each side, and most of them turn it over.' },
  schemes: { name: 'Schemes', emoji: '🗡️', text: 'Milady’s secret plans lie face down. When one is played, it is turned over and happens at once.' },
  spirits: { name: 'Spirits', emoji: '👻', text: 'Each of the Fey Folk who falls becomes a Spirit. More Spirits make their cards stronger.' },
  stop: { name: 'Stop', emoji: '✋', text: 'When the health of this fighter reaches a Stop, it does not move any further in this turn, neither down nor up.' },
  broken: { name: 'Broken', emoji: '💔', text: 'Excalibur is not out at 0 health: it breaks. After that its health never changes, and its cards also do what stands next to the broken sword.', legacy: true },
  scales: { name: 'Scales', emoji: '🐉', text: 'Each scale takes 1 health of an attack for the Dragon and is gone then.', legacy: true },
  mask: { name: 'Extra Power', emoji: '🎭', text: 'The less health the Green Knight has, the more Power his attacks get. The mask shows the most health he can have.', legacy: true },
  errant: { name: 'Cards this round', emoji: '🐎', text: 'Every card of Perceval that was played in this round adds 1 to his attacks.', legacy: true },
  tree: { name: 'Merlin’s tree', emoji: '🌳', text: 'Up to four markers climb the tree. “Activate the Trees” does everything they stand on.', legacy: true },
  crow: { name: 'Crow’s Eye', image: tokens.crow, text: 'When new cards are added, the other player picks first and shows the card to Morgan’s player.', legacy: true },
} satisfies Record<string, Sign>;

export type TokenId = keyof typeof TOKEN_SIGNS;
export type SignId = keyof typeof CARD_SIGNS | TokenId;
export const SIGNS: Record<SignId, Sign> = { ...CARD_SIGNS, ...TOKEN_SIGNS };

export const SignIcon: React.FC<{ id: SignId }> = ({ id }) => {
  const { image, emoji, cut } = SIGNS[id];
  if (image) return <img className="tt-sign" src={image} alt="" />;
  if (!cut) return <span className="tt-sign" aria-hidden="true">{emoji}</span>;
  const [card, x, y, half] = cut;
  return (
    <span
      className="tt-sign is-cut" aria-hidden="true"
      style={{
        backgroundImage: `url(/assets/tag-team/cards/${card}.webp)`,
        backgroundSize: `${36000 / (2 * half)}% auto`,
        backgroundPosition: `${((x - half) / (360 - 2 * half)) * 100}% ${((y - half) / (555 - 2 * half)) * 100}%`,
      }}
    />
  );
};

/** What a fighter has collected, or what lies on them, for the little signs under their Power. */
export function tokensOf(f: FighterRuntimeState, player: TagTeamPlayerState, turn: number, hp = f.hp): { id: TokenId; label: string }[] {
  const list: { id: TokenId; label: string }[] = [];
  const add = (id: TokenId, label = SIGNS[id].name) => { list.push({ id, label }); };
  switch (f.fighterId) {
    case 'bodvar': add('rage', f.isBear ? 'He is the bear' : `Rage ${f.rage ?? 0} of ${BEAR_RAGE}`); break;
    case 'ching-shih': add('ships', `${f.ships ?? 0} ${f.ships === 1 ? 'ship' : 'ships'}`); break;
    case 'joan': add('voice', `Next: ${((f.divineVoice ?? 0) + 1) % 2 ? '1 Power' : 'a halo'}`); break;
    case 'mephisto': add('serpent', f.serpentSide === 'black' ? 'Black Serpent' : 'White Serpent'); break;
    case 'milady': add('schemes', `${f.plantedSchemes?.length ?? 0} ${f.plantedSchemes?.length === 1 ? 'Scheme' : 'Schemes'}`); break;
    case 'the-fey-folk': add('spirits', `${f.feySpirits ?? 1} ${(f.feySpirits ?? 1) === 1 ? 'Spirit' : 'Spirits'}`); break;
    case 'the-wild-bunch': add('stop'); break;
    case 'excalibur': if (f.isBroken) add('broken'); break;
    case 'the-dragon': add('scales', `${f.scales ?? 0} of ${DRAGON_MAX_SCALES} scales`); break;
    case 'the-green-knight': add('mask', `+${greenKnightTempPower(hp)} in attacks`); break;
    case 'perceval': add('errant', `+${percevalCardsPlayed(player, turn - 1)} in attacks`); break;
    case 'merlin': add('tree', `${f.treeMarkers?.length ?? 0} of 4 markers`); break;
    case 'morgan': add('crow'); break;
    default:
  }
  if (f.hasGolemToken) add('golem');
  if (f.hasSheriffToken) add('sheriff');
  if (f.aflameTokens > 0) add('aflame', `Aflame! ${f.aflameTokens} of 5`);
  if (f.concentrationTokens > 0) add('concentration', f.concentrationTokens > 1 ? `Concentration ×${f.concentrationTokens}` : undefined);
  return list;
}

/** The name at the picture of a fighter, with a sign once the board has been turned over: the cards ask for it. */
export const faceName = (f: Pick<FighterRuntimeState, 'fighterId' | 'isBear' | 'isBroken'>): string =>
  `${FIGHTERS[f.fighterId].name}${f.isBear ? ' 🐻' : f.isBroken ? ` ${TOKEN_SIGNS.broken.emoji}` : ''}`;
