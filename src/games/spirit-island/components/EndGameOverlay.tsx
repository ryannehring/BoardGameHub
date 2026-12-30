import { BookOpen, Eye, Undo2, X } from 'lucide-react';
import { ALL_ELEMENTS, type GameState } from '../engine/types';
import { SPIRITS } from '../engine/spirits';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { endStory } from '../story';
import { ROMAN, victoryText } from '../tableRules';
import { ElementIcon } from './ElementIcon';
import { RulesInPlay } from './RulesInPlay';
import { SpiritPortrait } from './SpiritPortrait';
import { TableDialog } from './TableDialog';
import './endGame.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;

interface EndGameOverlayProps {
  state: GameState;
  tv: boolean;
  /** Down to a small button, so that the island can be seen. */
  peeking: boolean;
  onPeek: (on: boolean) => void;
  /** What comes after this game. */
  next: React.ReactNode;
}

/** Won or lost, and why, for people who have played it for the first time. */
export function EndGameOverlay({ state, tv, peeking, onPeek, next }: EndGameOverlayProps) {
  const story = endStory(state);
  if (!story) return null;
  if (peeking) return <div className="si-clash-peek-bar">
    <span className="si-clash-peek-label"><strong>{story.title}</strong></span>
    <button type="button" className="si-clash-btn is-primary" onClick={() => onPeek(false)}><Undo2 size={15} /> Back to the result</button>
  </div>;
  const won = state.winner === 'spirits';
  return <TableDialog label={story.title} className="si-end" onDismiss={() => onPeek(true)}>
    <div className="si-end-page" data-won={won} data-tv={tv || undefined}>
      <div className="si-end-spirits">{state.players.map(player => <figure key={player.id} style={{ '--spirit-color': player.color } as React.CSSProperties}>
        <SpiritPortrait id={player.spiritId} />
        <figcaption><b>{player.name}</b><small>{SPIRITS[player.spiritId].name}</small></figcaption>
      </figure>)}</div>
      <h2>{story.title}</h2>
      <p>{story.text}</p>
      <ul>
        <li><b>{state.turn}</b> {state.turn === 1 ? 'turn' : 'turns'}</li>
        <li><img src={TOK.town} alt="" /><b>{state.stats.invadersDestroyed}</b> Invaders destroyed</li>
        <li><img src={TOK.fear} alt="" /><b>{state.totalFearGenerated}</b> Fear, Terror Level {ROMAN[state.terrorLevel]}</li>
        <li><img src={TOK.blight} alt="" /><b>{Object.values(state.lands).reduce((sum, land) => sum + land.blight, 0)}</b> Blight on the island</li>
      </ul>
      {next}
      <button type="button" className="si-end-look" onClick={() => onPeek(true)}><Eye size="1.1em" /> Look at the island</button>
    </div>
  </TableDialog>;
}

interface RulesHelpModalProps {
  open: boolean;
  /** Null before a game: then the rules of the plain game. */
  state: GameState | null;
  onClose: () => void;
}

export function RulesHelpModal({ open, state, onClose }: RulesHelpModalProps) {
  if (!open) return null;
  return <TableDialog label="All the rules" onDismiss={onClose} maxWidth={650}>
    <div className="si-rules-heading">
      <h2 className="modal-title"><BookOpen size={20} /> All the rules</h2>
      <button type="button" className="btn btn-ghost" aria-label="Close rules" onClick={onClose}><X size={17} /></button>
    </div>
    <div className="si-table-guide">
      {state && <RulesInPlay state={state} />}
      <section>
        <h3>A turn</h3>
        <ol>
          <li><strong>Grow.</strong> Pick one way to grow and do all of it. Then you get Energy: the last number you can see in the Energy row of your spirit board.</li>
          <li><strong>Play cards.</strong> Pay their Energy. How many you may play is the last number you can see in the card row. The elements on them count for this turn. You can take a card back until you are finished.</li>
          <li><strong>Fast powers</strong> (red bird). Use your fast cards and fast innate powers, in any order.</li>
          <li><strong>The Invaders.</strong> The Blight card, your Fear cards, Ravage, Build, Explore. Then their cards move one step on.</li>
          <li><strong>Slow powers</strong> (blue turtle). Then the turn ends: damage heals, Defend is gone, and your used cards go to your discard pile until you take them back.</li>
        </ol>
      </section>
      <section>
        <h3>Your powers</h3>
        <ul>
          <li><strong>Range</strong> is how many lands away from your Presence a power reaches. 0 is the land itself.</li>
          <li>Two or more of your Presence in one land make a <strong>Sacred Site</strong>. Some powers start only there.</li>
          <li><strong>Elements</strong> are the symbols down the side of a card. With enough of them your innate powers work, and some cards do more.</li>
          <li>Every Presence you add opens the next space on your spirit board: more Energy, more cards or an element.</li>
        </ul>
        <div className="si-guide-elements">{ALL_ELEMENTS.map(element => <ElementIcon key={element} element={element} size={22} showLabel />)}</div>
      </section>
      <section>
        <h3>The Invaders</h3>
        <ul>
          <li>An Explorer has 1 health and does 1 damage, a Town 2, a City 3. Damage heals when the turn ends.</li>
          <li><strong>Ravage:</strong> all Invaders in the land do damage together. Defend takes some of it away. 2 or more adds 1 Blight, and the same damage also hits the Dahan, who have 2 health each. Those who are left hit back with 2 damage each.</li>
          <li><strong>Build:</strong> every land of that kind with Invaders gets a Town, or a City if it has more Towns than Cities.</li>
          <li><strong>Explore:</strong> 1 Explorer comes to every land of that kind that lies at the coast, or has a Town or a City in it or next to it.</li>
          <li><strong>Blight</strong> destroys 1 Presence of every spirit in its land. If the land had Blight already, 1 more goes to a neighbor.</li>
          {state?.useBranchAndClawPowers && <li>Wilds stop one Explorer, Disease stops one Build, and then they are gone. An Invader with Strife does no damage once. Beasts do nothing by themselves, but many powers use them.</li>}
        </ul>
      </section>
      <section>
        <h3>Fear</h3>
        <p>Destroying a Town brings 1 Fear, a City 2, and many powers bring more. {state ? `Every ${state.fearPoolMax} Fear earn` : 'Every 4 Fear for each player earn'} you a Fear card, which helps you in the Invaders’ turn.</p>
      </section>
      <section>
        <h3>How it ends</h3>
        <p><strong>You win:</strong> {state ? victoryText(state) : 'At Terror Level I when no Invader is left, after 3 Fear cards when no Town and no City is left, after 6 when no City is left. All 9 Fear cards win at once.'}</p>
        <p><strong>You lose</strong> when one of you has no Presence left on the island, when the Blight on the card runs out after the island is blighted, or when the Invaders have to explore and there is no card left.</p>
      </section>
    </div>
  </TableDialog>;
}
