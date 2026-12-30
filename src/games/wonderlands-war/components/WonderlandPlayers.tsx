import React from 'react';
import { Check, Crown, ShoppingBag } from 'lucide-react';
import { CASTLE_TOWER_ART, FACTION_FIG_ART, MADNESS_SHARD_ART } from '../assets';
import { count, FACTION_COLOR, FACTION_NAME, FACTION_RULE, num, questById, UNLOCKS } from '../data';
import { hazardCost, questGoal } from '../engine';
import { who } from '../tell';
import type { Chip, Player, QuestState } from '../types';
import type { HelpTarget } from '../WonderlandHelpCard';
import { ChipToken, Pawn } from '../WonderlandVisuals';

const colorOf = (player: Player): React.CSSProperties => ({ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties);

const KINDS = ['faction', 'wonder', 'artifact', 'ally', 'forge', 'madness', 'poison'];
const sorted = (chips: readonly Chip[]): Chip[] => [...chips].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.strength - b.strength);

/** Both parts of a secret quest, and how far the second one is. */
export const QuestCard: React.FC<{ quest: QuestState; player: Player | null }> = ({ quest, player }) => {
  const card = questById(quest.id);
  if (!card) return null;
  const goal = player && questGoal(player, quest.id);
  const both = quest.feat && goal?.met;
  return (
    <div className="ww-quest">
      <strong>{card.title}</strong>
      <p data-met={quest.feat || undefined}><b>In a battle:</b> {card.feat} {quest.feat && <em><Check aria-hidden="true" />done</em>}</p>
      <p data-met={goal?.met || undefined}><b>At the end:</b> {card.objective} {goal && <em>{goal.met && <Check aria-hidden="true" />}{goal.met ? 'so far yes' : `so far ${goal.now}`}</em>}</p>
      {player && <small>{both ? 'Both together: 9 points' : quest.feat ? '3 points already, 9 with the other part' : goal?.met ? '3 points, if it stays like this' : '3 points for each part, 9 for both'}</small>}
    </div>
  );
};

/** Everything that belongs to one player. What is in the bag, and the quests, are for the player alone. */
export const PlayerSheet: React.FC<{
  player: Player;
  you: number | null;
  score: number;
  /** `folded`: on a device for everybody the quests show only when somebody asks for them. */
  secrets: 'open' | 'folded' | 'closed';
  onHelp: (target: HelpTarget) => void;
}> = ({ player, you, score, secrets, onHelp }) => {
  const { faction, bag, exhausted, madnessTrack, castles, castleValue, supporterSupply, shards, leaderStrength, quests } = player;
  const mine = player.id === you;
  const skills = UNLOCKS.filter(({ id }) => player.unlocks.includes(id));
  const used = [...exhausted, ...madnessTrack];
  const chips = (list: readonly Chip[]) => <div className="ww-chips">{sorted(list).map((chip) => <ChipToken key={chip.id} chip={chip} faction={faction} small onClick={() => onHelp({ kind: 'chip', chip, faction })} />)}</div>;
  const cards = quests.map((quest) => <QuestCard key={quest.id} quest={quest} player={player} />);
  return (
    <section className="ww-sheet-of" style={colorOf(player)} aria-label={mine ? 'Your things' : `What ${player.name} has`}>
      <header>
        <img src={FACTION_FIG_ART[faction]} alt="" />
        <div>
          <h2>{who(player, you).name}</h2>
          <p><b>{FACTION_NAME[faction]}:</b> {FACTION_RULE[faction]}{player.ai && !player.standIn ? ' Played by the computer.' : ''}</p>
        </div>
        <strong aria-label={count(score, 'point')}>{num(score)}</strong>
      </header>
      <ul className="ww-facts">
        <li><Crown aria-hidden="true" /><span>Leader</span><b>strength {leaderStrength}</b></li>
        <li><Pawn /><span>Supporters</span><b>{supporterSupply} left to place</b></li>
        <li><img src={CASTLE_TOWER_ART} alt="" /><span>Castles</span><b>{castles.length} × {castleValue} points</b></li>
        <li><img src={MADNESS_SHARD_ART} alt="" /><span>Shards</span><b>{shards ? `${shards}, minus ${count(shards, 'point')}` : 'none'}</b></li>
      </ul>
      <h3><ShoppingBag aria-hidden="true" /> {mine ? 'Your bag' : 'Bag'}: {count(bag.length, 'chip')}</h3>
      {secrets === 'closed' ? <p>{mine ? '' : `Only ${player.name} can look into it.`}</p> : chips(bag)}
      {used.length > 0 && (
        <>
          <h3>Used, back in the next round: {used.length}</h3>
          {chips(used)}
          {madnessTrack.length > 0 && <p>The next Madness costs {count(hazardCost(player, { kind: 'madness', madness: 1 }), 'unit')}.</p>}
        </>
      )}
      {skills.length > 0 && (
        <>
          <h3>{skills.length === 1 ? 'Skill' : 'Skills'}</h3>
          <ul className="ww-skills">{skills.map(({ id, name, detail }) => <li key={id}><b>{name}:</b> {detail}</li>)}</ul>
        </>
      )}
      {quests.length > 0 && (secrets === 'closed' ? <h3>{count(quests.length, 'secret quest')}</h3>
        : secrets === 'folded' ? <details><summary>{count(quests.length, 'secret quest')} of {player.name}</summary>{cards}</details>
        : <><h3>{mine ? 'Your secret quests' : 'Secret quests'}</h3>{cards}</>)}
    </section>
  );
};

/** The others in short. A tap shows more. */
export const OtherPlayers: React.FC<{ players: readonly Player[]; you: number | null; scoreOf: (player: Player) => number; onHelp: (target: HelpTarget) => void }> = ({ players, you, scoreOf, onHelp }) => (
  <section className="ww-others" aria-label="The players">
    {players.map((player) => (
      <button key={player.id} type="button" style={colorOf(player)} onClick={() => onHelp({ kind: 'player', seat: player.id })}>
        <img src={FACTION_FIG_ART[player.faction]} alt="" />
        <span>
          <strong>{who(player, you).name}</strong>
          <small>{FACTION_NAME[player.faction]}{player.ai && !player.standIn ? ' · computer' : ''}, {count(scoreOf(player), 'point')}</small>
        </span>
        <span className="ww-has">
          <i title={`Leader: strength ${player.leaderStrength}`}><Crown aria-label="Leader" />{player.leaderStrength}</i>
          <i title={`${count(player.supporterSupply, 'supporter')} left to place`}><Pawn />{player.supporterSupply}</i>
          <i title={count(player.castles.length, 'castle')}><img src={CASTLE_TOWER_ART} alt="Castles" />{player.castles.length}</i>
          <i title={count(player.shards, 'shard')}><img src={MADNESS_SHARD_ART} alt="Shards" />{player.shards}</i>
          <i title={`${count(player.bag.length, 'chip')} in the bag`}><ShoppingBag aria-label="Chips" />{player.bag.length}</i>
        </span>
      </button>
    ))}
  </section>
);
