import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { PLAYER_COLOR_HEX, RULEBOOK_URL, cardImageUrl } from '../assets';
import { BOARD_SIDES } from '../data/board';
import { cardDef } from '../data/cards';
import { turnStories } from '../story';
import type { ArnakState, BoardSide, CardInst, PlayerState } from '../types';
import { plural } from './ArnakPieces';

/** A panel at the side of a big screen, and the whole screen of a phone. */
const Drawer: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="arnak-drawer" role="dialog" aria-modal="false" aria-label={title}>
    <div className="arnak-drawer-head">
      <h3>{title}</h3>
      <button type="button" className="arnak-sheet-x" onClick={onClose} aria-label={`Close: ${title}`}>
        <X size={20} />
      </button>
    </div>
    {children}
  </div>
);

/** Every turn of the match in one line, the latest first. */
export const JournalDrawer: React.FC<{ state: ArnakState; me: number | null; onClose: () => void }> = ({ state, me, onClose }) => (
  <Drawer title="Journal" onClose={onClose}>
    <ol className="arnak-log-list">
      {turnStories(state, me, 60).map((story) => {
        const color = story.player !== null && state.players[story.player]?.color;
        return (
          <li key={story.key} style={color ? { borderColor: PLAYER_COLOR_HEX[color] } : undefined}>
            {story.text}
          </li>
        );
      })}
    </ol>
  </Drawer>
);

/** Played cards, decks and the cards that are out of the game. */
export const PilesDrawer: React.FC<{ state: ArnakState; player: PlayerState; mine: boolean; onInspectCard: (id: string) => void; onClose: () => void }> = ({
  state, player, mine, onInspectCard, onClose,
}) => {
  const { artifactDeck, itemDeck, artifactExile, itemExile, fearDeck } = state.board;
  const cards = (list: CardInst[], none: string) =>
    list.length ? (
      <div className="arnak-thumbs">
        {list.map((c) => (
          <button key={c.uid} type="button" aria-label={cardDef(c.id).name} onClick={() => onInspectCard(c.id)}>
            <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
          </button>
        ))}
      </div>
    ) : (
      <p className="arnak-muted">{none}</p>
    );
  return (
    <Drawer title="Cards and decks" onClose={onClose}>
      <div className="arnak-camp">
        <section>
          <div className="arnak-field-label">{mine ? 'Played by you' : `Played by ${player.name}`} this round</div>
          {cards(player.play, 'No cards yet.')}
        </section>
        <section>
          <div className="arnak-field-label">{mine ? 'Your deck' : `The deck of ${player.name}`}</div>
          <p>
            {plural(player.deck.length, 'card')} to draw. New items go under it. When the round ends, the played cards are shuffled and go under it too.
          </p>
        </section>
        <section>
          <div className="arnak-field-label">On the table</div>
          <p>🏺 {plural(artifactDeck.length, 'artifact')} to come</p>
          <p>🧭 {plural(itemDeck.length, 'item')} to come</p>
          <p>👁️ {plural(fearDeck, 'Fear card')} left</p>
        </section>
        <section>
          <div className="arnak-field-label">Out of the game</div>
          {cards([...artifactExile, ...itemExile].slice(-12).map((id, i) => ({ id, uid: `${id}-${i}` })), 'No cards yet.')}
        </section>
      </div>
    </Drawer>
  );
};

/** All the rules in short, for the side of the board in play. */
export const RulesModal: React.FC<{ side: BoardSide; onClose: () => void }> = ({ side, onClose }) => (
  <TableDialog className="bgh-dialog-frame" maxWidth={740} label="The rules of Lost Ruins of Arnak" onDismiss={onClose}>
    <div className="arnak-modal arnak-parchment">
      <header>
        <h2>The rules</h2>
        <button type="button" className="arnak-sheet-x" onClick={onClose} aria-label="Close: The rules">
          <X size={20} />
        </button>
      </header>
      <p>
        There are five rounds. In your turn you take <strong>one action</strong>, and before or after it anything with a lightning bolt ⚡ for free. Then
        the next player goes. When you have nothing left to do, you <strong>pass</strong>: that ends the round for you.
      </p>
      <h3>The actions</h3>
      <ul>
        <li>
          <strong>Go to a site.</strong> Pay the way with cards from your hand, and your archaeologist brings the reward of the site. You have two
          archaeologists, and they come back when the round ends.
        </li>
        <li>
          <strong>Discover a site.</strong> It costs 3 compasses on level 1 and 6 on level 2, and the way. You take the idols, get the reward of the new
          site at once, and wake up its guardian.
        </li>
        <li>
          <strong>Overcome a guardian</strong> beside your archaeologist. Pay its price for 5 points and a bonus to use once. If it is still there when the
          round ends, you get a Fear card, which costs 1 point.
        </li>
        <li>
          <strong>Buy a card.</strong> Artifacts, left of the blue moon, cost compasses and can be used at once. Items, right of it, cost coins and go under
          your deck.
        </li>
        <li>
          <strong>Research.</strong> Pay to move your magnifying glass or your notebook one step up the {BOARD_SIDES[side].name} track. The notebook can never
          be higher than the glass. In the Lost Temple at the top you can buy temple tiles.
        </li>
        <li>
          <strong>Play a card</strong> without a lightning bolt. Playing an artifact from your hand costs 1 tablet.
        </li>
      </ul>
      <h3>The way</h3>
      <p>
        A card pays with the symbols in its top corner, instead of being played. Anything pays for a boot 🥾. A plane ✈️ pays for anything, and you can hire
        one for 2 coins. A car 🚙 does not pay for a ship ⛴️, or the other way round.
      </p>
      <h3>Words on the cards</h3>
      <ul>
        <li>
          <strong>Exile a card:</strong> it leaves the game for good. That is best for Fear, and for the cards you started with.
        </li>
        <li>
          <strong>Use up a card:</strong> it does nothing, and comes back later like a card you played.
        </li>
        <li>
          <strong>The reward of a site:</strong> what its picture shows. Some cards bring it to you without going there.
        </li>
        <li>
          <strong>Levels:</strong> the bottom row is level 0, the two rows above it are level 1, and the sites at the top are level 2.
        </li>
      </ul>
      {side === 'snake' && (
        <>
          <h3>Only on this side of the board</h3>
          <p>
            In row 4 assistants wait to be rescued. The step there costs an idol that is not in a slot yet, and your magnifying glass takes one of them along.
            In row 7 you pick one of the bonus tiles that are left.
          </p>
        </>
      )}
      <h3>The rows of the {BOARD_SIDES[side].name}</h3>
      <ul className="arnak-rule-rows">
        {BOARD_SIDES[side].rows.slice(1).map((r) => (
          <li key={r.row}>
            <strong>Row {r.row}</strong>
            <span>
              🔍 {r.glassText} <em>{plural(r.glassPoints, 'point')}</em>
            </span>
            <span>
              📓 {r.bookText} <em>{plural(r.bookPoints, 'point')}</em>
            </span>
          </li>
        ))}
      </ul>
      <h3>The points</h3>
      <p>
        The rows of your two markers, temple tiles, idols (3 each), empty idol slots, guardians (5 each) and cards. Fear counts minus. Whoever has the most points
        after five rounds wins.
      </p>
      <p>
        <a href={RULEBOOK_URL} target="_blank" rel="noreferrer">
          The printed rulebook (PDF)
        </a>
      </p>
      <footer className="arnak-modal-foot">
        <button type="button" className="arnak-btn emerald" onClick={onClose}>
          Back to the game
        </button>
      </footer>
    </div>
  </TableDialog>
);
