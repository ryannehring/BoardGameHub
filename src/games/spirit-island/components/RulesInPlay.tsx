import { FEAR_CARDS } from '../engine/powers';
import type { GameState } from '../engine/types';
import { rulesInPlay } from '../tableRules';

/** The Adversary, the Scenario and any Fear Cards turned face up. */
export function RulesInPlay({ state }: { state: GameState }) {
  const waiting = [...state.earnedFearCards, ...state.fearDeck];
  const shown = (state.shownFearIds ?? []).filter(id => waiting.includes(id));
  return <>
    {rulesInPlay(state).map(({ title, rules }) => <section key={title}>
      <h3>{title}</h3>
      <ul>{rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
    </section>)}
    {shown.length > 0 && <section>
      <h3>Face-up Fear {shown.length === 1 ? 'Card' : 'Cards'}</h3>
      {shown.map(id => {
        const card = FEAR_CARDS[id];
        const place = state.fearDeck.indexOf(id);
        return <details key={id}>
          <summary>{card.name} · {place < 0 ? 'earned' : place === 0 ? 'next in the deck' : `card ${place + 1} in the deck`}</summary>
          <ul><li>Terror I: {card.terror1}</li><li>Terror II: {card.terror2}</li><li>Terror III: {card.terror3}</li></ul>
        </details>;
      })}
    </section>}
  </>;
}
