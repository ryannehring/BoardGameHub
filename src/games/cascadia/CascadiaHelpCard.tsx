import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ANIMAL_META, HABITAT_META } from './assets';
import { KindIcon } from './CascadiaDock';
import { CardPoints, KindCompare, ScoringList } from './CascadiaScoring';
import { getScoringCard } from './data';
import { isAnimal, isLand, kindLabel, landBonusText, tileText } from './tell';
import type { CascadiaPlayer, CascadiaState, PlacedTile, PointKind, Points } from './types';

export type CascadiaInspectTarget =
  | { kind: 'points'; of: PointKind }
  | { kind: 'tile'; tile: PlacedTile }
  | { kind: 'guide' };

interface CascadiaHelpCardProps {
  target: CascadiaInspectTarget;
  state: CascadiaState;
  /** The player at this device, or null. */
  me: CascadiaPlayer | null;
  nameOf: (player: CascadiaPlayer) => string;
  worth: (player: CascadiaPlayer) => Points;
  onClose: () => void;
}

const Dialog: React.FC<{ title: string; kind?: PointKind; onClose: () => void; children: React.ReactNode }> = ({ title, kind, onClose, children }) => (
  <div className="cas-modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="cas-modal-card">
      <div className="cas-modal-head">
        <h2>{kind && <KindIcon kind={kind} />}{title}</h2>
        <button type="button" className="cas-icon-btn" onClick={onClose} aria-label={`Close: ${title}`}><X size={20} /></button>
      </div>
      {children}
    </div>
  </div>
);

/** A closer look at something on the table. */
export const CascadiaHelpCard: React.FC<CascadiaHelpCardProps> = ({ target, state, me, nameOf, worth, onClose }) => (
  target.kind === 'guide' ? <CascadiaRules players={state.players.length} goals={<ScoringList state={state} me={me} worth={worth} />} onClose={onClose} />
    : target.kind === 'points' ? <Dialog title={kindLabel(target.of)} kind={target.of} onClose={onClose}><KindHelp state={state} kind={target.of} nameOf={nameOf} worth={worth} /></Dialog>
    : <Dialog title={target.tile.isStarter ? 'The first tiles' : 'A tile'} onClose={onClose}><TileHelp tile={target.tile} /></Dialog>
);

/** What a kind of points is, and who has how many. */
const KindHelp: React.FC<Pick<CascadiaHelpCardProps, 'state' | 'nameOf' | 'worth'> & { kind: PointKind }> = ({ state, kind, nameOf, worth }) => {
  if (isAnimal(kind)) {
    const card = getScoringCard(kind, state.scoringConfig.cards[kind]);
    return (
      <div className="cas-inspect">
        <img src={card.image} alt={`Goal card: ${kindLabel(kind)}`} />
        <div>
          <p>{card.wish}</p>
          <CardPoints card={card} />
          <KindCompare state={state} kind={kind} nameOf={nameOf} worth={worth} />
        </div>
      </div>
    );
  }
  return (
    <div className="cas-text">
      {isLand(kind)
        ? <p>Every tile of your biggest {HABITAT_META[kind].one} is 1 point. Tiles belong together where the same land touches. At the end: {landBonusText(state.players.length)}.</p>
        : <p>An animal on a tile with a white pinecone gives you one. Before you take a pair, spend it to mix any tile with any animal, or to swap animals. Each one you keep is 1 point at the end.</p>}
      <KindCompare state={state} kind={kind} nameOf={nameOf} worth={worth} />
    </div>
  );
};

const TileHelp: React.FC<{ tile: PlacedTile }> = ({ tile }) => (
  <div className="cas-inspect">
    <img src={tile.image} alt="" style={tile.isStarter ? undefined : { transform: `rotate(${tile.rotation * 60}deg)` }} />
    <div className="cas-text">
      <p>{tileText(tile)}</p>
      <p>{tile.token ? `${ANIMAL_META[tile.token].a[0].toUpperCase()}${ANIMAL_META[tile.token].a.slice(1)} lives here.` : 'Nobody lives here yet.'}</p>
      {tile.keystone && <p><KindIcon kind="pinecone" /> The animal that moves in here gives you a pinecone.</p>}
    </div>
  </div>
);

/** All the rules. Before the game begins, nobody knows yet how many will play, and with which goals. */
export const CascadiaRules: React.FC<{ players?: number; goals?: React.ReactNode; onClose: () => void }> = ({ players, goals, onClose }) => {
  const [tab, setTab] = useState<'rules' | 'goals'>('rules');
  return (
    <Dialog title="All the rules" onClose={onClose}>
      {goals && (
        <div className="cas-tabs" role="tablist">
          {([['rules', 'How it works'], ['goals', 'What brings points']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="cas-tab" onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
      )}
      {tab === 'goals' ? goals : (
        <div className="cas-text">
          <h3>Your turn</h3>
          <ol>
            <li><b>Take a pair.</b> Four pairs are on offer, each a tile and an animal. You get both.</li>
            <li><b>Lay the tile</b> next to your land, turned as you like. The lands do not have to match. But where the same land touches, your forest, river and so on gets bigger.</li>
            <li><b>The animal moves in</b> on any free tile of yours that shows its picture. The new tile counts too. Each tile is a home for one animal. If there is no home, or you do not want the animal, it goes back into the bag.</li>
          </ol>
          <p>Then a new pair comes up, and it is the next player’s turn. After 20 turns each the game is over.</p>
          <h3>Pinecones</h3>
          <ul>
            <li>Some tiles show a white pinecone. The animal that moves in there gives you a pinecone.</li>
            <li>Before you take a pair, you can spend pinecones, as many as you like. For each one you either take any tile with any animal, or swap as many of the animals on offer as you like.</li>
          </ul>
          <h3>Too many of a kind</h3>
          <ul>
            <li>Three animals of a kind on offer: once in your turn you can swap these three for free.</li>
            <li>Four of a kind: they are all swapped at once.</li>
          </ul>
          <h3>The points</h3>
          <ul>
            <li>Every animal wants something else. The goal cards say what, and what it is worth.</li>
            <li>For every kind of land, each tile of your biggest one is 1 point.</li>
            {players === 1 && <li>Every land with 7 tiles or more brings 2 more.</li>}
            {(players ?? 2) === 2 && <li>{!players && 'Two players: '}Whoever has the bigger one of a land gets 2 more. If they are the same, both get 1.</li>}
            {(players ?? 3) > 2 && <li>{!players && 'Three or four players: '}The biggest one of each land brings 3 more, the second 1. If two share the first place, both get 2. If three or four do, each gets 1. Then there is nothing for the second. A shared second place brings nothing.</li>}
            <li>Each pinecone you still have is 1 point.</li>
            <li>The most points win. After a tie, whoever has more pinecones wins.</li>
          </ul>
        </div>
      )}
    </Dialog>
  );
};
