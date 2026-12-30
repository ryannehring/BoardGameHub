import React, { useEffect, useRef } from 'react';
import type { GameGuide } from '../../hub/tableCoach';
import { COMPANIONS, MINIONS } from './mapData';
import type { ActionDieFace, CompanionId, MinionId, Side } from './types';
import { capital, FACE_NAME } from './wotrEngine';
import { WotrDialog } from './WotrDialog';
import { Counter, DieFace, NationSign, PICTURE, Portrait, unitPicture } from './WotrPieces';

/* The game in a minute, and all of its rules in short sentences. Every one of them is what the engine does. */

export const wotrGuide: GameGuide = {
  name: 'War of the Ring',
  cards: [
    {
      title: 'Two ways to win',
      text: 'Free Peoples: bring the Ring to Mount Doom, or take cities and strongholds of the Shadow worth 4 points. Shadow: take 10 points, or bring the Ring-bearers to 12 Corruption.',
      image: PICTURE.cover,
    },
    {
      title: 'One die, one action',
      text: 'In every round both sides roll their dice, and then you take turns. The picture on a die says what it can do. Tap one of your dice, and you see everything that is possible.',
      art: (
        <div className="wr-guide-art" aria-hidden="true">
          <DieFace side="fp" face="character" /><DieFace side="fp" face="muster" /><DieFace side="shadow" face="army" /><DieFace side="shadow" face="event" />
        </div>
      ),
    },
    {
      title: 'The Ring travels in secret',
      text: 'The die with the sword moves the Fellowship one hidden step. Everybody sees how many steps it has walked, but not where it is, until it shows itself or is found.',
      art: (
        <div className="wr-guide-art" aria-hidden="true">
          <Portrait who="strider" /><Counter src={PICTURE.fellowship} /><Portrait who="gandalf_grey" />
        </div>
      ),
    },
    {
      title: 'The Eye searches',
      text: 'When the Fellowship moves, the Shadow rolls one die for each die in the Hunt Box. After a hit a Hunt tile is drawn. It can cost Corruption, or one of the companions.',
      art: (
        <div className="wr-guide-art" aria-hidden="true">
          <DieFace side="shadow" face="eye" /><img src={PICTURE.eyeTile} alt="" />
        </div>
      ),
    },
    {
      title: 'Nations join the war',
      text: 'At the start no nation is at war. The die with the helmet brings a nation closer, step by step. Only nations at war can recruit and attack.',
      art: (
        <div className="wr-guide-art" aria-hidden="true">
          <NationSign nation="gondor" /><NationSign nation="rohan" /><NationSign nation="sauron" /><NationSign nation="isengard" />
        </div>
      ),
    },
    {
      title: 'Battles',
      text: 'Each unit brings one die, up to 5. A 5 or a 6 hits; stronghold defenders may fight in the open or withdraw behind the walls (6s to hit in every round). Leaders reroll misses. After a round the attacker may go on, and an open-field defender may retreat.',
      art: (
        <div className="wr-guide-art" aria-hidden="true">
          <img src={unitPicture('elite', 'fp')} alt="" /><img src={unitPicture('leader', 'shadow')} alt="" /><img src={unitPicture('elite', 'shadow')} alt="" />
        </div>
      ),
    },
  ],
};

export type RuleTopic = 'win' | 'round' | 'dice' | 'fellowship' | 'hunt' | 'nations' | 'armies' | 'battles' | 'sieges' | 'troops' | 'characters' | 'cards' | 'rings';

const DICE: readonly { face: ActionDieFace; sides: readonly Side[]; text: string }[] = [
  { face: 'character', sides: ['fp', 'shadow'], text: 'One army with a leader marches or attacks. Free Peoples: move or hide the Fellowship, send companions away, or move those who have left. Shadow: move the Nazgûl and the minions.' },
  { face: 'army', sides: ['shadow'], text: 'Two armies march, or one army attacks. The Free Peoples get this side only through an Elven Ring.' },
  { face: 'muster', sides: ['fp', 'shadow'], text: 'Recruit troops, or move a nation one step closer to war. The Shadow can also bring in a minion.' },
  { face: 'muster_army', sides: ['fp', 'shadow'], text: 'Works like a Muster die or like an Army die.' },
  { face: 'event', sides: ['fp', 'shadow'], text: 'Draw a card, or play any card.' },
  { face: 'will_of_the_west', sides: ['fp'], text: 'Works like any other die. Only this one brings in Aragorn or Gandalf the White.' },
  { face: 'eye', sides: ['shadow'], text: 'Goes into the Hunt Box and searches for the Fellowship.' },
];

const COMES: Partial<Record<CompanionId | MinionId, string>> = {
  aragorn: 'Comes with a Will of the West die, when Strider stands in Minas Tirith, Dol Amroth or Pelargir and the place is yours.',
  gandalf_white: 'Comes with a Will of the West die, when Gandalf the Grey has left the Fellowship or died, and a minion is or was in play.',
  gollum: 'Comes by himself, when all companions are gone.',
  saruman: 'Comes with a Muster die, when Isengard is at war and Orthanc is not under siege.',
  witch_king: 'Comes with a Muster die to an army of Sauron, when Sauron and one nation of the Free Peoples are at war.',
  mouth_of_sauron: 'Comes with a Muster die to a stronghold of Sauron, when the Fellowship is in Mordor or all nations of the Free Peoples are at war.',
};

/** How somebody comes into play who is not there at the start. */
export const comesWhen = (who: CompanionId | MinionId): string | undefined => COMES[who];

const PEOPLE: readonly (CompanionId | MinionId)[] = [
  'gandalf_grey', 'strider', 'legolas', 'gimli', 'boromir', 'meriadoc', 'peregrin', 'gollum', 'aragorn', 'gandalf_white', 'saruman', 'witch_king', 'mouth_of_sauron',
];

const Lines: React.FC<{ list: readonly string[] }> = ({ list }) => <ul>{list.map((line) => <li key={line}>{line}</li>)}</ul>;

const RULES: readonly { id: RuleTopic; title: string; body: React.ReactNode }[] = [
  {
    id: 'win', title: 'How to win', body: (
      <Lines list={[
        'Free Peoples: when the Ring reaches Mount Doom, you win at once.',
        'Shadow: when the Ring-bearers, Frodo and Sam, have 12 Corruption, you win at once.',
        'There are also points for cities and strongholds that you take from the other side: 1 for a city, 2 for a stronghold.',
        'At the end of a round 10 points win for the Shadow, and 4 points win for the Free Peoples. If both have enough, the Shadow wins.',
      ]} />
    ),
  },
  {
    id: 'round', title: 'A round', body: (
      <ol>
        <li>Both sides draw 2 cards, one from each of their decks. 6 cards in the hand are the limit.</li>
        <li>The Free Peoples can show where the Fellowship is, choose who guides it, or enter Mordor.</li>
        <li>The Shadow puts dice into the Hunt Box. They search for the Fellowship.</li>
        <li>Both roll their dice: 4 for the Free Peoples, 7 for the Shadow. Some characters bring 1 more.</li>
        <li>You take turns, and each die is one action. The Free Peoples begin. Whoever has fewer dice left can also wait.</li>
        <li>When all dice are used, the points are counted. If nobody has won, a new round begins.</li>
      </ol>
    ),
  },
  {
    id: 'dice', title: 'What the dice can do', body: (
      <>
        <ul className="wr-rule-dice">
          {DICE.map(({ face, sides, text }) => (
            <li key={face}><span>{sides.map((side) => <DieFace key={side} side={side} face={face} />)}</span><p><b>{FACE_NAME[face]}.</b> {text}</p></li>
          ))}
        </ul>
        <p>A die can also play a card that shows the same sign.</p>
      </>
    ),
  },
  {
    id: 'fellowship', title: 'The Fellowship', body: (
      <Lines list={[
        'On the map you see where the Fellowship was last seen, and how many steps it has walked since then. Nobody knows where it is now.',
        'Before the dice are rolled it can show itself, in any place within that many steps. In a city or stronghold of the Free Peoples it rests: 1 Corruption less, and the nation there becomes active.',
        'When the Hunt finds it, the Free Peoples say where it was. Then it has to hide before it can go on. That takes a Character die or a Will of the West. With Strider as the guide any die does it.',
        'The guide is one of the companions with the highest level. Some guides have a gift.',
        'From Morannon or Minas Morgul it goes into Mordor. Five steps lead to Mount Doom, and each one draws a Hunt tile. A round without a try costs 1 Corruption.',
      ]} />
    ),
  },
  {
    id: 'hunt', title: 'The Hunt for the Ring', body: (
      <Lines list={[
        'When the Fellowship moves, the Shadow rolls one die for each of its dice in the Hunt Box, but never more than 5. A 6 is a hit.',
        'The second step in a round is easier to notice: a 5 or a 6 is a hit then. For the third one it is a 4 or more.',
        'A stronghold of the Shadow, a Shadow army and a Nazgûl in the place where the Fellowship was last seen each give one missed die a second try.',
        'After a hit a Hunt tile is drawn. Its number is the damage. An Eye does as much damage as there were hits, and the Fellowship is found. Some other tiles find it, too.',
        'The Ring-bearers can take the damage as Corruption. Or one companion gives himself up: that takes away as much damage as his level.',
        'In Mordor an Eye does 1 damage for each die in the Hunt Box, and some tiles stop the step.',
      ]} />
    ),
  },
  {
    id: 'nations', title: 'Nations and war', body: (
      <Lines list={[
        'Every nation begins a few steps away from war. A Muster die moves one of your nations one step closer.',
        'A nation also takes a step when it is attacked, and when one of its places is taken.',
        'Most nations of the Free Peoples are not active at first, and then they cannot take the last step. They become active when an enemy enters their land or attacks, when the Fellowship shows itself in one of their cities or strongholds, or when a companion comes there.',
        'Only nations at war recruit with dice, attack, and march into the land of other nations.',
      ]} />
    ),
  },
  {
    id: 'armies', title: 'Armies', body: (
      <Lines list={[
        'All of your troops in one region are an army, with 10 units at most. Regulars and Elites are units. Leaders, Nazgûl and characters go with them.',
        'An army marches one region at a time, together or without 1 unit that stays there.',
        'An empty city, town or stronghold of the other side is yours when you march in.',
      ]} />
    ),
  },
  {
    id: 'battles', title: 'Battles', body: (
      <Lines list={[
        'Both sides roll one die for each unit, 5 at most. A 5 or a 6 is a hit.',
        'Leaders, Nazgûl and characters lead: for each point one missed die is rolled again.',
        'Is the defender in a city or in a fortification? Then the attacker needs a 6 in the first round.',
        'A hit takes 1 Regular away, or turns 1 Elite into a Regular. This is done for you, so that as many of your dice as possible stay.',
        'In each round both can use one card for its battle text. It is gone after that.',
        'After a round the attacker stops or attacks again. Then the defender can fall back to a free place next to it.',
        'If the attacker wins, the army marches in.',
      ]} />
    ),
  },
  {
    id: 'sieges', title: 'Strongholds and sieges', body: (
      <Lines list={[
        'In a stronghold the defender can fight in the open or go behind the walls. 5 units find room there.',
        'As long as somebody is behind the walls, the stronghold is not taken. The attacker stands before it: that is a siege.',
        'Whoever storms the walls needs a 6 in every round. The defender still hits with a 5 or a 6.',
        'One die is one round of storming. For one more round an Elite of the attacker becomes a Regular.',
        'The army inside can break out. That is a battle in the open.',
      ]} />
    ),
  },
  {
    id: 'troops', title: 'New troops', body: (
      <Lines list={[
        'A Muster die brings 1 Elite, or two others to two different places.',
        'They come to free cities, towns and strongholds of a nation that is at war. Leaders come only to troops, and Nazgûl only to strongholds of Sauron.',
        'Troops of the Free Peoples that fall are gone for good. Troops of the Shadow can be recruited again.',
      ]} />
    ),
  },
  {
    id: 'characters', title: 'Who is who', body: (
      <ul className="wr-rule-people">
        {PEOPLE.map((who) => {
          const { name, abilitySummary } = COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId];
          return <li key={who}><Portrait who={who} /><p><b>{capital(name)}.</b> {abilitySummary}{COMES[who] && <small>{COMES[who]}</small>}</p></li>;
        })}
      </ul>
    ),
  },
  {
    id: 'cards', title: 'Cards', body: (
      <Lines list={[
        'Each side has two decks: Character cards and Strategy cards. Every card can be used in two ways.',
        'With a die: the upper text. It takes a die with the sign of the card, or an Event die.',
        'In a battle: the lower text, without a die.',
        'Some cards stay on the table until something ends them. Tap a card to read when.',
      ]} />
    ),
  },
  {
    id: 'rings', title: 'Elven Rings', body: (
      <Lines list={[
        'The Free Peoples have three Rings at the start. In your turn one of them turns one of your dice to another side, and then you take your action.',
        'After that the Shadow gets this Ring and can use it once. The Shadow can also turn a die into an Eye.',
        'No Ring makes a Will of the West.',
      ]} />
    ),
  },
];

/** All the rules, one topic at a time. */
export const WotrRules: React.FC<{ topic: RuleTopic | null; onClose: () => void }> = ({ topic, onClose }) => {
  const here = useRef<HTMLDetailsElement>(null);
  useEffect(() => { here.current?.scrollIntoView({ block: 'start' }); }, [topic]);
  if (!topic) return null;
  return (
    <WotrDialog title="All the rules" maxWidth={760} className="wr-rules" onClose={onClose}>
      {RULES.map(({ id, title, body }) => (
        <details key={id} name="wr-rules" open={id === topic} ref={id === topic ? here : undefined}>
          <summary>{title}</summary>
          <div>{body}</div>
        </details>
      ))}
    </WotrDialog>
  );
};
