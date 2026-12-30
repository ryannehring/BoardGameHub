import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import {
  allyChipArt, chipArt, FACTION_CARD_ART, FACTION_FIG_ART, factionChipArt, FORGE_CHIP_ART, MADNESS_CHIP_ART, POISON_CHIP_ART,
  REGION_ART, SHIELD_ART, WONDER_FIG_ART,
} from './assets';
import {
  ALLY_NAME, ALLY_RULE, ALLY_STRENGTH, ALLY_TYPES, count, FACTION_COLOR, FACTION_NAME, FACTION_RULE, FORGE_SPACES, QUESTS,
  REGION_NAME, rewardText, UNLOCKS, wonderById, WONDERS, wonderText,
} from './data';
import { unitsInRegion } from './engine';
import { chipText, who } from './tell';
import type { Chip, FactionId, RegionId, Reward, WonderState } from './types';
import { FACTIONS, isWar, warOrder } from './viewHelpers';
import { RewardSign } from './WonderlandVisuals';

export type RulesPart = 'tea' | 'war' | 'chips' | 'leaders' | 'end';

export type HelpTarget =
  | { kind: 'rules'; part?: RulesPart }
  | { kind: 'player'; seat: number }
  | { kind: 'leader'; faction: FactionId }
  | { kind: 'chip'; chip: Chip; faction: FactionId }
  | { kind: 'cup'; plate: number }
  | { kind: 'wonder'; id: string }
  | { kind: 'region'; region: RegionId };

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** What a thing on a cup is good for. */
function rewardNote(reward: Reward): string {
  switch (reward.kind) {
    case 'supporters': return 'They go to one region, and each one is a unit there. Madness takes units.';
    case 'shards': return 'You roll 1 to 3 of them. Each one costs a point at the end.';
    case 'castle': return 'In a region where you have none. It brings points at the end, and 2 strength when you fight there.';
    case 'leader': return 'Your leader is stronger from now on, up to 6.';
    case 'quest': return 'Only you can see it. One part brings 3 points, both together 9.';
    case 'quest-pick': return 'You see two and keep one. One part brings 3 points, both together 9.';
    case 'madness-out': return 'A Madness chip leaves your bag for good.';
    case 'unlock': return `Choose one of four: ${UNLOCKS.map(({ name }) => name).join(', ')}.`;
    case 'wonder': return 'Choose one of the three in the middle of the table.';
    case 'forge': return 'For your bag, strength 1. After a battle in which you have drawn it, you may forge a chip.';
    case 'ally': return `For your bag, strength ${ALLY_STRENGTH[reward.ally][reward.tier]}. ${ALLY_RULE[reward.ally]}`;
  }
}

const Signs: React.FC<{ rewards: readonly Reward[] }> = ({ rewards }) => (
  <ul className="ww-help-list">
    {rewards.map((reward, i) => <li key={i}><RewardSign reward={reward} /><p><b>{capital(rewardText(reward))}.</b> {rewardNote(reward)}</p></li>)}
  </ul>
);

const ALL_SIGNS: readonly Reward[] = [
  { kind: 'supporters', n: 2 }, { kind: 'leader' }, { kind: 'castle' }, { kind: 'wonder' }, { kind: 'unlock' }, { kind: 'quest' }, { kind: 'forge' }, { kind: 'madness-out' }, { kind: 'shards' },
];

const Row: React.FC<{ image: string; title: string; card?: boolean; children: React.ReactNode }> = ({ image, title, card, children }) => (
  <li><img src={image} alt="" className={card ? 'is-card' : undefined} /><p><b>{title}</b> {children}</p></li>
);

const RULES: Record<RulesPart, { label: string; text: React.ReactNode }> = {
  tea: {
    label: 'Tea party',
    text: (
      <>
        <p>There are three rounds, each with a tea party and a war. The most points after the third war win.</p>
        <h3>Take a cup</h3>
        <p>Everybody takes four cups, one at a time. Walk ahead to any cup you like, and get what it shows. The cups that you pass stay on the table. Alice walks the other way around.</p>
        <h3>The Head of the table</h3>
        <p>Whoever comes round to it has to stop there. New cups come to the empty places, and you roll for shards: 1 to 3, and each one costs a point at the end. Then you may take any cup.</p>
        <h3>Your units</h3>
        <p>You have 14 supporters. They stay on the map until they are lost, and lost ones come back to you. After your fourth cup, your leader goes to one region and fights there in this round.</p>
        <h3>When the tea is over</h3>
        <p>Every bag gets one more Madness chip. Whoever has the most shards gets another one, but half of these shards go away.</p>
        <h3>The signs on the cups</h3>
        <Signs rewards={ALL_SIGNS} />
        <p>A round picture is a chip for your bag, with its strength. See “Chips”.</p>
      </>
    ),
  },
  war: {
    label: 'War',
    text: (
      <>
        <p>The regions are fought for one after the other, in the order of the numbers on the map. You fight wherever you have a unit: a supporter, your leader or a Wonderlandian.</p>
        <h3>Strength</h3>
        <p>You begin with the strength of your leader and of the Wonderlandians in that region, and 2 more for a castle there. Supporters add nothing: they are your lives.</p>
        <h3>Draw or stop</h3>
        <p>Everybody draws a first chip. Then you take turns: draw another one, or stop for good in this battle. It is over when nobody goes on, when the last one who still draws has the most, or when somebody has 25.</p>
        <h3>Madness</h3>
        <p>Your first Madness chip in a war costs 1 unit where you fight, the second one 2, the third one 3, and the fourth one 4, also in another region. After the fourth all your used chips come back into the bag, and it begins with 1 again. No units left: you are out, and get nothing there.</p>
        <h3>The shield</h3>
        <p>Once in every battle it sends a Madness or Poison chip back into your bag.</p>
        <h3>Who gets what</h3>
        <p>The strongest gets the points of the region and builds a castle there. The second one gets half of the points. After a tie for the first place, each of them chooses the points or a castle, and there is no second place. Whoever is alone chooses as well.</p>
        <h3>Gold spaces: {FORGE_SPACES.join(', ')}</h3>
        <p>End a battle exactly there, and you may forge one of the chips that you have drawn in it. The chip leaves your bag for good. You choose what you get: 4 points (once in the game), a stronger leader, 2 more supporters, or castles that count more. The third chip for the same thing also brings a relic, strength 2.</p>
        <h3>Bets</h3>
        <p>Whoever does not fight may bet on the winner. Right: a weak ally chip for the bag. Wrong: a shard, minus 1 point.</p>
        <p>Used chips come back into your bag when the war is over.</p>
      </>
    ),
  },
  chips: {
    label: 'Chips',
    text: (
      <>
        <p>You begin with four house chips (1, 2, 2 and 3) and two Madness chips. Cups bring more. A chip that you have drawn comes back only in the next round.</p>
        <ul className="ww-help-list">
          <Row image={factionChipArt('alice', 2)} title="House chip.">Your own chips, strength 1 to 3.</Row>
          {ALLY_TYPES.map((ally) => <Row key={ally} image={allyChipArt(ally, 'strong')} title={`${ALLY_NAME[ally]}, weak ${ALLY_STRENGTH[ally].weak}, strong ${ALLY_STRENGTH[ally].strong}.`}>{ALLY_RULE[ally]}</Row>)}
          <Row image={FORGE_CHIP_ART} title="Forge chip, 1.">After a battle in which you have drawn it, you may forge a chip.</Row>
          <Row image={MADNESS_CHIP_ART[1]} title="Madness.">Costs units: 1, then 2, then 3, then 4. After the fourth, all your used chips come back into the bag.</Row>
          <Row image={POISON_CHIP_ART} title="Poison.">From a cup that the Jabberwock has poisoned. Costs 1 unit, and then he gets it back.</Row>
          <Row image={SHIELD_ART.ready} title="Shield.">Not in the bag: you have it in every battle, and can use it once there.</Row>
        </ul>
      </>
    ),
  },
  leaders: {
    label: 'Leaders',
    text: (
      <>
        <p>Every leader begins with strength 2 and has one special ability.</p>
        <ul className="ww-help-list">{FACTIONS.map((faction) => <Row key={faction} card image={FACTION_FIG_ART[faction]} title={`${FACTION_NAME[faction]}.`}>{FACTION_RULE[faction]}</Row>)}</ul>
        <h3>Skills</h3>
        <ul className="ww-skills">{UNLOCKS.map(({ id, name, detail }) => <li key={id}><b>{name}:</b> {detail}</li>)}</ul>
        <h3>Wonderlandians</h3>
        <p>A figure is a unit and brings its strength where it stands. If Madness takes it, it comes back to you in the next tea party.</p>
        <ul className="ww-help-list">
          {WONDERS.map((wonder) => <Row key={wonder.id} card image={WONDER_FIG_ART[wonder.id]} title={`${wonder.name}${wonder.kind === 'figure' ? `, strength ${wonder.strength}` : ''}.`}>{wonder.blurb}</Row>)}
        </ul>
      </>
    ),
  },
  end: {
    label: 'Points',
    text: (
      <>
        <ul className="ww-help-list is-plain">
          <li><p><b>Battles.</b> The points of a region for the strongest, half of them for second place.</p></li>
          <li><p><b>Extra points.</b> Roses and some Wonderlandians bring them right after a battle.</p></li>
          <li><p><b>Forged chips.</b> 4 points for one chip in the game, 2 more for every rose, and 1 more with Keen forge.</p></li>
          <li><p><b>Castles.</b> 3 points each at the end, and up to 6 if you forge chips for them. At most one in each region.</p></li>
          <li><p><b>Shards.</b> Each one costs a point.</p></li>
          <li><p><b>Secret quests.</b> 3 points for the part in a battle or the part at the end, 9 for both.</p></li>
        </ul>
        <p>The number beside every name is what everybody can see: with castles and shards, but without the end of the secret quests. After a tie at the end, fewer shards win, and then more castles.</p>
        <h3>All the secret quests</h3>
        <ul className="ww-help-list is-plain">{QUESTS.map(({ id, title, feat, objective }) => <li key={id}><p><b>{title}.</b> In a battle: {feat} At the end: {objective}</p></li>)}</ul>
      </>
    ),
  },
};

const LEADER_NOTE: Record<FactionId, string> = {
  alice: 'Everybody else walks to the right, and Alice walks to the left. So she often meets cups that the others have left behind.',
  hatter: 'Once in every tea party he fills the empty places with new cups, without a roll for shards, and takes any cup on the table.',
  queen: 'When a cup brings more than one supporter, she may send them to different regions.',
  jabberwock: 'When it is his turn and no cup is poisoned, he poisons one. Whoever else takes it gets a Poison chip into the bag, and loses a unit when it is drawn.',
  cheshire: 'After a roll of 2 or 3 shards, the Cat may hand one of them to somebody else.',
};

const Region: React.FC<{ game: WonderState; region: RegionId; you: number | null }> = ({ game, region, you }) => {
  const values = game.tiles[region] ?? [0, 0, 0];
  const nth = warOrder(game).indexOf(region) + 1;
  const there = game.players.filter((player) => unitsInRegion(player, region) > 0 || player.castles.includes(region));
  return (
    <>
      <p>{isWar(game) ? 'It is' : 'It will be'} number {nth} in the order of the battles, and worth <b>{count(values[game.round - 1], 'point')}</b>. Round 1: {values[0]}, round 2: {values[1]}, round 3: {values[2]}.</p>
      {there.length ? (
        <ul className="ww-help-list">
          {there.map((player) => {
            const things = [
              player.leaderRegion === region && `the leader (strength ${player.leaderStrength})`,
              ...player.wonders.filter((figure) => figure.region === region).map(({ id }) => `${wonderText(id)} (strength ${wonderById(id)?.strength})`),
              player.supporters[region] > 0 && count(player.supporters[region], 'supporter'),
              player.castles.includes(region) && 'a castle (strength 2)',
            ].filter(Boolean);
            return <Row key={player.id} card image={FACTION_FIG_ART[player.faction]} title={`${who(player, you).name}:`}>{things.join(', ')}.</Row>;
          })}
        </ul>
      ) : <p>Nobody is there yet.</p>}
    </>
  );
};

function chipNote({ kind, madness, ally, wonderId }: Chip): string {
  switch (kind) {
    case 'faction': return 'One of your own chips.';
    case 'ally': return ally ? ALLY_RULE[ally] : '';
    case 'forge': return 'After a battle in which you have drawn it, you may forge a chip.';
    case 'artifact': return 'A relic, for three forged chips of the same kind.';
    case 'wonder': return wonderById(wonderId ?? '')?.blurb ?? '';
    case 'madness': return `${madness === 2 ? 'It costs one unit more than a plain one. ' : ''}In a war the first one costs you 1 unit, the second one 2, the third one 3, and the fourth one 4. After the fourth, all your used chips come back into the bag.`;
    case 'poison': return 'It costs you 1 unit when you draw it, and then it goes back to the Jabberwock.';
  }
}

/** Everything that can be looked up: the rules, and whatever somebody has tapped. */
export const WonderlandHelpCard: React.FC<{
  target: Exclude<HelpTarget, { kind: 'player' }>;
  game: WonderState | null;
  you: number | null;
  onTarget: (target: HelpTarget) => void;
  onSheets: () => void;
  onClose: () => void;
}> = ({ target, game, you, onTarget, onSheets, onClose }) => {
  const part = target.kind === 'rules' ? target.part ?? 'tea' : null;
  const wonder = target.kind === 'wonder' ? wonderById(target.id) : undefined;
  const cup = target.kind === 'cup' ? game?.plates[target.plate] : undefined;
  const title = target.kind === 'rules' ? 'The rules'
    : target.kind === 'leader' ? FACTION_NAME[target.faction]
    : target.kind === 'region' ? REGION_NAME[target.region]
    : target.kind === 'chip' ? capital(chipText(target.chip))
    : wonder?.name ?? cup?.card?.label ?? 'An empty place';
  const image = target.kind === 'leader' ? FACTION_CARD_ART[target.faction]
    : target.kind === 'region' ? REGION_ART[target.region]
    : target.kind === 'chip' ? chipArt(target.chip, target.faction)
    : wonder ? WONDER_FIG_ART[wonder.id] : null;
  return (
    <TableDialog key={target.kind} className="bgh-dialog ww-help" label={title} onDismiss={onClose} maxWidth={target.kind === 'rules' ? 680 : 480}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="ww-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={20} /></button>
      </header>
      {part ? (
        <>
          <div className="ww-help-parts" role="group" aria-label="Parts of the rules">
            {(Object.keys(RULES) as RulesPart[]).map((id) => <button key={id} type="button" aria-pressed={id === part} onClick={() => onTarget({ kind: 'rules', part: id })}>{RULES[id].label}</button>)}
          </div>
          <div className="ww-help-text" key={part}>{RULES[part].text}</div>
          <footer><button type="button" onClick={onSheets}>Sheets of the printed game</button><button type="button" className="is-go" onClick={onClose}>Close</button></footer>
        </>
      ) : (
        <div className="ww-help-text" data-kind={target.kind} style={target.kind === 'leader' ? { '--fc': FACTION_COLOR[target.faction] } as React.CSSProperties : undefined}>
          {image && <img className="ww-help-art" src={image} alt="" />}
          {target.kind === 'leader' && <><p><b>{FACTION_RULE[target.faction]}</b></p><p>{LEADER_NOTE[target.faction]}</p></>}
          {target.kind === 'chip' && <><p>{chipNote(target.chip)}</p>{(target.chip.counted ?? 0) > target.chip.strength && <p>In this battle it counts <b>{target.chip.counted}</b>.</p>}</>}
          {target.kind === 'region' && game && <Region game={game} region={target.region} you={you} />}
          {wonder && <><p><b>{wonder.kind === 'figure' ? `Strength ${wonder.strength}. ` : ''}{wonder.blurb}</b></p><p>{wonder.kind === 'figure' ? 'The figure is a unit where it stands. If Madness takes it, it comes back to you in the next tea party.' : 'They go into your bag, and come out like all your other chips.'}</p></>}
          {cup?.card && (
            <>
              <Signs rewards={cup.card.fixed} />
              {cup.card.choice && <><h3>And one of these</h3><Signs rewards={cup.card.choice.flat()} /></>}
              {cup.card.corrupt && <><h3>If you roll for shards, also</h3><Signs rewards={cup.card.corrupt} /></>}
              {cup.poison && <ul className="ww-help-list"><Row image={POISON_CHIP_ART} title="Poisoned!">Whoever takes this cup gets a Poison chip into the bag. Only the Jabberwock can take it back.</Row></ul>}
            </>
          )}
          {target.kind === 'cup' && !cup?.card && <p>New cups come when somebody stops at the Head of the table.</p>}
        </div>
      )}
    </TableDialog>
  );
};
