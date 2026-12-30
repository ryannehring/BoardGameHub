import React from 'react';
import { ALL_ANIMALS, ALL_HABITATS, HABITAT_META } from './assets';
import { KindIcon } from './CascadiaDock';
import { getScoringCard } from './data';
import { isAnimal, kindLabel, landBonusText, pointsWord } from './tell';
import type { Animal, CascadiaPlayer, CascadiaState, Points, ScoringCardDef } from './types';

/** "1 pair 4 · 2 pairs 11". */
export const CardPoints: React.FC<{ card: ScoringCardDef }> = ({ card }) => (
  <ul className="cas-card-points">
    {card.points.map(([what, n]) => <li key={what}>{what} <b>{n}</b></li>)}
  </ul>
);

const Yours: React.FC<{ points?: number }> = ({ points }) => (points === undefined ? null : <span className="cas-pill is-gold">You: {points} {pointsWord(points)}</span>);

/** What counts in this match, and what the player at this device has so far. */
export const ScoringList: React.FC<{
  state: CascadiaState; me: CascadiaPlayer | null; worth: (player: CascadiaPlayer) => Points; onCard?: (animal: Animal) => void;
}> = ({ state, me, worth, onCard }) => {
  const { cards } = state.scoringConfig;
  const mine: Partial<Points> = me ? worth(me) : {};
  const others = state.players.filter((p) => p.id !== me?.id).map((p) => ({ name: p.name, points: worth(p) }));
  return (
    <div className="cas-goals">
      {ALL_ANIMALS.map((animal) => {
        const card = getScoringCard(animal, cards[animal]);
        const picture = <img src={card.image} alt={`Goal card: ${kindLabel(animal)}`} />;
        return (
          <article key={animal} className="cas-goal">
            {onCard ? <button type="button" onClick={() => onCard(animal)} aria-label={`Show the card: ${kindLabel(animal)}`}>{picture}</button> : picture}
            <div>
              <h3>{kindLabel(animal)} <Yours points={mine[animal]} /></h3>
              <p>{card.wish}</p>
              <CardPoints card={card} />
            </div>
          </article>
        );
      })}
      <article className="cas-goal is-plain">
        <h3>Your biggest lands</h3>
        <p>For every kind of land, each tile of your biggest one is 1 point. At the end: {landBonusText(state.players.length)}.</p>
        <ul className="cas-lands">
          {ALL_HABITATS.map((land) => {
            const best = others.reduce<(typeof others)[number] | null>((top, o) => (!top || o.points[land] > top.points[land] ? o : top), null);
            return (
              <li key={land}>
                <KindIcon kind={land} /> <span>{HABITAT_META[land].label}</span> {me && <b>{mine[land]}</b>}
                {best && <small>{best.name} {best.points[land]}</small>}
              </li>
            );
          })}
        </ul>
      </article>
      <article className="cas-goal is-plain">
        <h3><KindIcon kind="pinecone" /> Pinecones <Yours points={mine.pinecone} /></h3>
        <p>Each pinecone you still have at the end is 1 point.</p>
      </article>
    </div>
  );
};

/** The kinds of points in one row, for everybody at the table. */
export const KindCompare: React.FC<{
  state: CascadiaState; kind: keyof Points; nameOf: (player: CascadiaPlayer) => string; worth: (player: CascadiaPlayer) => Points;
}> = ({ state, kind, nameOf, worth }) => (
  <ul className="cas-compare">
    {state.players.map((p) => {
      const n = worth(p)[kind];
      return <li key={p.id}><i className="cas-swatch" style={{ background: p.color }} />{nameOf(p)} <b>{isAnimal(kind) ? `${n} ${pointsWord(n)}` : n}</b></li>;
    })}
  </ul>
);
