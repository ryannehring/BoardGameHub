import React, { useState } from 'react';
import { Crown, Sparkles, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { ALLY_CARD_ART, FACTION_BOARD_ART, POISON_CUP_ART, REFERENCE_SHEETS, chipArt, rewardArt } from './assets';
import { ALLY_NAME, ALLY_STRENGTH, ALLY_TYPES, count, FACTION_NAME, rewardText } from './data';
import { chipText } from './tell';
import type { Chip, FactionId, Plate, Reward, TeaCard } from './types';
import { FACTIONS } from './viewHelpers';

/** A supporter. The same little figure stands for them on the cups, on the map and in the questions. */
export const Pawn: React.FC<{ className?: string; glide?: string; from?: string }> = ({ className = '', glide, from }) => (
  <svg className={`ww-pawn ${className}`.trim()} viewBox="0 0 16 20" aria-hidden="true" data-glide={glide} data-glide-from={from}>
    <path d="M8 1a4.2 4.2 0 0 1 2.6 7.5c1 3 2.4 5.6 4 8.2.5.9 0 2.3-1.2 2.3H2.6c-1.2 0-1.7-1.4-1.2-2.3 1.6-2.6 3-5.2 4-8.2A4.2 4.2 0 0 1 8 1z" />
  </svg>
);

/** What a chip shows, or what it has counted in this battle. */
export const ChipToken: React.FC<{
  chip: Chip;
  faction: FactionId;
  small?: boolean;
  selected?: boolean;
  className?: string;
  /** It travels to its place, see useGlide. */
  from?: string;
  onClick?: () => void;
}> = ({ chip, faction, small, selected, className = '', from, onClick }) => {
  const bad = chip.kind === 'madness' || chip.kind === 'poison';
  const value = chip.counted ?? chip.strength;
  const more = value > chip.strength;
  const label = `${chipText(chip)}${more ? `, counts ${value} here` : ''}`;
  const look = `ww-chip ${small ? 'is-small' : ''} ${selected ? 'is-on' : ''} ${className}`.replace(/\s+/g, ' ').trim();
  const face = (
    <>
      <img src={chipArt(chip, faction)} alt="" />
      {!bad && <b data-more={more || undefined}>{value}</b>}
    </>
  );
  const glide = from ? { 'data-glide': `chip-${chip.id}`, 'data-glide-from': from } : {};
  return onClick
    ? <button type="button" className={look} aria-label={label} title={label} aria-pressed={selected} onClick={onClick} {...glide}>{face}</button>
    : <span className={look} role="img" aria-label={label} title={label} {...glide}>{face}</span>;
};

/** One thing that a cup gives, as a picture with its number. */
export const RewardSign: React.FC<{ reward: Reward }> = ({ reward }) => {
  const art = rewardArt(reward);
  switch (reward.kind) {
    case 'supporters': return <span className="ww-sign"><Pawn />{reward.n}</span>;
    case 'leader': return <span className="ww-sign"><Crown aria-hidden="true" /><b>+1</b></span>;
    case 'unlock': return <span className="ww-sign"><Sparkles aria-hidden="true" /></span>;
    case 'madness-out': return <span className="ww-sign"><img src={art!} alt="" /><b>−1</b></span>;
    case 'ally': return <span className="ww-sign is-chip"><img src={art!} alt="" /><b>{ALLY_STRENGTH[reward.ally][reward.tier]}</b></span>;
    case 'quest-pick': return <span className="ww-sign"><img src={art!} alt="" className="is-card" />/<img src={art!} alt="" className="is-card" /></span>;
    case 'shards': return <span className="ww-sign is-cost"><img src={art!} alt="" /></span>;
    default: return <span className="ww-sign"><img src={art!} alt="" className={reward.kind === 'castle' || reward.kind === 'forge' ? undefined : 'is-card'} /></span>;
  }
};

const ALLY_WORD = { soldier: 'Soldier', flamingo: 'Flamingo', rose: 'Rose', rook: 'Rook', creature: 'Creature' } as const;

/** In one word, for the narrow cups on a phone. */
const shortWord = (reward: Reward): string => {
  switch (reward.kind) {
    case 'supporters': return '';
    case 'ally': return ALLY_WORD[reward.ally];
    case 'castle': return 'Castle';
    case 'leader': return 'Leader';
    case 'quest':
    case 'quest-pick': return 'Quest';
    case 'madness-out': return 'Madness';
    case 'unlock': return 'Skill';
    case 'wonder': return 'Figure';
    case 'forge': return 'Forge';
    case 'shards': return 'Shards';
  }
};

const wideWord = (reward: Reward): string => {
  switch (reward.kind) {
    case 'ally': return `${reward.tier} ${ALLY_WORD[reward.ally].toLowerCase()}`;
    case 'castle': return 'castle';
    case 'shards': return 'shards';
    case 'wonder': return 'Wonderlandian';
    case 'quest': return 'secret quest';
    case 'quest-pick': return '1 of 2 quests';
    case 'madness-out': return '1 Madness less';
    case 'unlock': return 'new skill';
    case 'forge': return 'forge chip';
    case 'leader': return 'stronger leader';
    case 'supporters': return count(reward.n, 'supporter');
  }
};

function cupWord({ fixed }: TeaCard, wide: boolean): string {
  if (wide) return fixed.map(wideWord).join(', ');
  const main = [...fixed].sort((a, b) => Number(a.kind === 'supporters' || a.kind === 'shards') - Number(b.kind === 'supporters' || b.kind === 'shards'))[0];
  return shortWord(main);
}

/** "1 supporter and a weak rose", with everything that is in it. */
const fullText = (card: TeaCard): string => [
  card.fixed.map(rewardText).join(', '),
  card.choice ? `and ${card.choice.map((half) => half.map(rewardText).join(', ')).join(' or ')}` : '',
  card.corrupt ? `and ${card.corrupt.map(rewardText).join(', ')}, if you roll for shards` : '',
].filter(Boolean).join(', ');

export const Cup: React.FC<{
  plate: Plate;
  round: number;
  wide: boolean;
  /** It can be taken now, or it stands past the Head of the table. */
  reach: 'now' | 'past' | null;
  poisoning: boolean;
  chosen: boolean;
  /** A new cup comes in after the ones before it. */
  late: number;
  style: React.CSSProperties;
  onTap: () => void;
}> = ({ plate: { card, poison }, round, wide, reach, poisoning, chosen, late, style, onTap }) => {
  if (!card) return <div className="ww-cup is-empty" style={style} aria-hidden="true" />;
  const word = cupWord(card, wide);
  const more = card.choice
    ? <span className="ww-cup-more">{card.choice.map((half, i) => <React.Fragment key={i}>{i > 0 && <em>or</em>}{half.map((reward, j) => <RewardSign key={j} reward={reward} />)}</React.Fragment>)}</span>
    : card.corrupt && <span className="ww-cup-more">{card.corrupt.map((reward, i) => <RewardSign key={i} reward={reward} />)}<em>for</em><RewardSign reward={{ kind: 'shards' }} /></span>;
  return (
    <button
      type="button" className="ww-cup" data-round={round} data-reach={reach ?? undefined} data-poisoning={(poisoning && reach !== null) || undefined} aria-pressed={chosen}
      style={{ ...style, '--late': late } as React.CSSProperties} onClick={onTap}
      aria-label={`${poisoning && reach ? 'Poison ' : reach === 'now' ? 'Take ' : ''}${card.label}: ${fullText(card)}${poison ? '. Poisoned' : ''}${reach === 'past' ? '. Past the Head of the table' : ''}`}
    >
      <span className="ww-cup-signs">{card.fixed.map((reward, i) => <RewardSign key={i} reward={reward} />)}</span>
      {word && !(more && !wide) && <span className="ww-cup-word">{word}</span>}
      {more}
      {poison && <img src={POISON_CUP_ART} alt="" className="ww-cup-poison" />}
    </button>
  );
};

/** The printed sheets of the game, for whoever knows it from the table. */
export const SheetsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const sheets = [
    ...REFERENCE_SHEETS,
    ...FACTIONS.map((faction) => ({ id: faction as string, title: FACTION_NAME[faction], image: FACTION_BOARD_ART[faction] })),
    ...ALLY_TYPES.map((ally) => ({ id: ally as string, title: ALLY_NAME[ally], image: ALLY_CARD_ART[ally] })),
  ];
  const [at, setAt] = useState<string>(sheets[0].id);
  const sheet = sheets.find(({ id }) => id === at) ?? sheets[0];
  return (
    <TableDialog className="bgh-dialog ww-help" label="Sheets of the printed game" onDismiss={onClose} maxWidth={980}>
      <header>
        <h2>Sheets of the printed game</h2>
        <button type="button" className="ww-close" onClick={onClose} aria-label="Close: Sheets of the printed game"><X size={20} /></button>
      </header>
      <p className="ww-help-lead">These are pictures of the printed game. A few rules are simpler here: the rules in this app are the ones that count.</p>
      <div className="ww-help-parts" role="group" aria-label="Sheets">
        {sheets.map(({ id, title }) => <button key={id} type="button" aria-pressed={id === at} onClick={() => setAt(id)}>{title}</button>)}
      </div>
      <img className="ww-sheet" src={sheet.image} alt={sheet.title} />
    </TableDialog>
  );
};
