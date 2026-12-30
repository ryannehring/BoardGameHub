import React, { useMemo } from 'react';
import { actionsFor } from '../actions';
import { CLASSES_IN_PLAY, POLICY_DEFS, POLICY_ORDER, ROLE_META } from '../data';
import { createHegemonyGame } from '../engine';
import type { HegemonyState, PolicySection, RoleId } from '../types';
import { CLASS_NAME, lawText } from '../words';
import { colorVar, ROLE_PICTURE, SheetFrame } from './HegParts';

const END_OF_ROUND: readonly string[] = [
  'Every company that runs makes its goods and pays its wages. Each union brings 1 Influence.',
  'The families of the Working Class and the Middle Class eat 1 food for each step of their population. What is missing is bought where it is cheapest.',
  'Everybody pays taxes to the State (including the Middle Class for each running outside company where its workers work). Whoever has too little money gets a loan of 50.',
  'The table votes about every law that was proposed.',
  'Points are counted. Working Class: 2 for each union. Middle Class: if more shops run than its Prosperity, it goes up one step. Capitalists: the income becomes savings, then 1 point for each step they reach and 3 more for each new one. The State: the two lowest numbers of trust, and 1 for each law it wants.',
  'Every loan costs 5. Everybody gets 5 new cards, and new workers come from abroad.',
];

const FINAL: readonly string[] = [
  'Laws 1 to 5: A counts for the Working Class, B for the Middle Class, C for the Capitalists. One law is 1 point, all five are 18 (15 for the Middle Class).',
  'Goods left with the Capitalists and the Middle Class: 1 point for 2 food, or for 3 of another kind. The State counts the public services in the same way, 3 for 1 point.',
  'Money: 1 point for 10 (Working Class, at most 15 points), for 15 (Middle Class) or for 30 (the State). The savings of the Capitalists have counted already.',
  'Loans: the Capitalists lose 5 points for each. The others pay 55 for each, and lose 1 point for every 5 they cannot pay.',
  'After a tie, whoever comes first in turn order wins.',
];

const WORDS: ReadonlyArray<[string, string]> = [
  ['Population', 'It grows with the number of your workers. It says how much food you need, and how much you have to use at once.'],
  ['Prosperity', 'Every time you use health care, education or luxury it goes up one step, and you get the points of that step.'],
  ['Influence', 'Each one is a vote more when the table votes. You decide in secret how many you pay.'],
  ['Trust', 'How content a class is with the State, from 1 to 10. It drops by half after every round.'],
  ['Stays until the end of the round', 'A worker who has just been sent, or who got a high wage or a bonus, can neither leave nor strike.'],
];

/** All the rules, with the actions as the game really plays them. Without a match it shows the first turn of four classes. */
export const HegRules: React.FC<{ state?: HegemonyState | null; me?: RoleId | null; onClose: () => void }> = ({ state, me = null, onClose }) => {
  const table = useMemo(() => state ?? createHegemonyGame({ playerCount: 4, seats: {}, seed: 1 }), [state]);
  const roles = [...table.turnOrder].sort((a, b) => Number(b === me) - Number(a === me));
  return (
    <SheetFrame wide kicker="Hegemony" title="All the rules" onClose={onClose}>
      <div className="heg-rules">
        <h3>What you want</h3>
        <p>Each of you leads one class. With two players these are the Working Class and the Capitalists, with three also the Middle Class, with four also the State. After five rounds the most points win.</p>

        <h3>Your turn</h3>
        <p>A round has five turns for everybody. Each turn you use one of your cards: do what it says, or give it away and take a basic action. Once a turn you can take a free action as well, before the card or after it.</p>

        {roles.map((role) => {
          const defs = actionsFor(table, role);
          const list = (free: boolean) => <ul>{defs.filter((d) => d.free === free).map((d) => <li key={d.key}><b>{d.label}.</b> {d.sub}.</li>)}</ul>;
          return (
            <section key={role} style={colorVar(ROLE_META[role].color)}>
              <h3><img src={ROLE_PICTURE[role]} alt="" />{ROLE_META[role].name}{role === me && ' (you)'}</h3>
              <p>{ROLE_META[role].about}</p>
              <h4>For a card that is given away</h4>{list(false)}
              <h4>Free actions</h4>{list(true)}
            </section>
          );
        })}
        <p className="heg-note">{state ? 'The numbers are as they are right now.' : 'The numbers are those of the first turn.'}</p>

        <h3>Workers and companies</h3>
        <p>A company runs when all its places are filled. Some places need a trained worker, the others take anybody. The wage is for all workers of a company together, and goes to their class. A company on strike makes nothing and pays nothing, until its owner pays the high wage or a bonus, or the round ends.</p>

        <h3>Votes</h3>
        <p>Whoever proposes a law moves it one step. The vote is at the end of the round, or at once for 1 Influence. Five cubes come out of the bag, and each votes as its class does. Then everybody can add Influence. More votes for it than against it: the law changes. After a tie the one who proposed it pays 1 Influence and wins, if there is one left. A law that gets through is 3 points for whoever proposed it, and 1 point for everybody whose votes helped.</p>

        <h3>The seven laws</h3>
        {POLICY_ORDER.map((pid) => (
          <section key={pid} style={colorVar(POLICY_DEFS[pid].color)}>
            <h4>{POLICY_DEFS[pid].number}. {POLICY_DEFS[pid].name}</h4>
            <ul>{(['A', 'B', 'C'] as PolicySection[]).map((sec) => <li key={sec} data-now={table.policies[pid] === sec || undefined}><b>{sec}.</b> {lawText(table, pid, sec)}</li>)}</ul>
          </section>
        ))}

        <h3>The end of a round</h3>
        <ol>{END_OF_ROUND.map((text) => <li key={text}>{text}</li>)}</ol>
        {table.playerCount === CLASSES_IN_PLAY[4].length && <p>With too many loans (the law on fiscal policy says how many) the State is broke: lenders set six laws back, take its money, and every class trusts it only half as much.</p>}

        <h3>The end of the game</h3>
        <ul>{FINAL.map((text) => <li key={text}>{text}</li>)}</ul>

        <h3>Words</h3>
        <dl>{WORDS.map(([word, text]) => <React.Fragment key={word}><dt>{word}</dt><dd>{text}</dd></React.Fragment>)}</dl>
        {me && <p className="heg-note">You lead {CLASS_NAME[me]}.</p>}
      </div>
    </SheetFrame>
  );
};
