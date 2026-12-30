import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { getCardDef } from './data';
import { cardsWord, getOpponent, getPlayer } from './engine';
import { seatFaction, sideColor } from './factions';
import { Catalog } from './SwdbHelp';
import { onTurnIn, ownerIn, personIn, tell, type Reader } from './tell';
import type { CardInstance, Faction, StarWarsDeckState } from './types';
import type { Readable } from './usePlay';
import type { PileKind } from './SwdbZones';

interface PileSheetProps {
  pile: PileKind | null;
  state: StarWarsDeckState;
  near: Faction;
  reader: Reader;
  onRead: (what: Readable) => void;
  onClose: () => void;
}

/** All cards of a pile. The newest one comes first. */
export const PileSheet: React.FC<PileSheetProps> = ({ pile, state, near, reader, onRead, onClose }) => {
  if (!pile) return null;
  const me = getPlayer(state, near);
  const them = getOpponent(state, near);
  const newest = (cards: readonly CardInstance[]) => [...cards].reverse();
  const whose = (seat: Faction) => ownerIn(state, seat, reader);
  const { title, note, groups }: { title: string; note: string; groups: { heading?: string; cards: readonly CardInstance[] }[] } =
    pile === 'my-deck' ? {
      title: `${whose(near)} deck`, note: 'Sorted by name: nobody knows in which order the cards come.',
      groups: [{ cards: [...me.deck].sort((a, b) => getCardDef(a.defId).name.localeCompare(getCardDef(b.defId).name)) }],
    }
    : pile === 'my-discard' ? { title: `${whose(near)} discard pile`, note: 'When the deck is empty, these cards are shuffled and become the deck again.', groups: [{ cards: newest(me.discard) }] }
    : pile === 'their-discard' ? { title: `${whose(them.faction)} discard pile`, note: `${cardsWord(them.deck.length)} in the deck now. When it is empty, these cards are shuffled and become the deck again.`, groups: [{ cards: newest(them.discard) }] }
    : pile === 'galaxy-discard' ? { title: 'Discarded from the galaxy row', note: 'When the galaxy deck is empty, these cards are shuffled and come back.', groups: [{ cards: newest(state.galaxyDiscard) }] }
    : {
      title: 'Exiled cards', note: 'They are out of the game.',
      groups: [
        ...[me, them].filter((p) => p.exile?.length).map((p) => ({ heading: `${whose(p.faction)} cards`, cards: newest(p.exile!) })),
        ...(state.exiled.length > 0 ? [{ cards: newest(state.exiled) }] : []),
      ],
    };
  const count = groups.reduce((sum, g) => sum + g.cards.length, 0);
  return (
    <TableDialog className="bgh-dialog-frame" maxWidth={860} label={title} onDismiss={onClose}>
      <div className="sw-sheet">
        <header>
          <h2>{title} ({count})</h2>
          <button type="button" className="sw-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
        </header>
        <div className="sw-sheet-body">
          <p>{count === 0 ? 'There is no card here now.' : note}</p>
          {groups.map(({ heading, cards }) => (
            <section key={heading ?? ''}>
              {heading && <h3>{heading}</h3>}
              <Catalog of={cards.map((c) => ({ kind: 'card', def: getCardDef(c.defId) }))} onRead={onRead} />
            </section>
          ))}
        </div>
      </div>
    </TableDialog>
  );
};

/** Everything that happened, turn by turn. The newest turn comes first, and each turn is told from its beginning. */
export const LogSheet: React.FC<{ state: StarWarsDeckState; reader: Reader; onClose: () => void }> = ({ state, reader, onClose }) => {
  const turns = [...new Set(state.log.map((e) => e.turn))];
  return (
    <TableDialog className="bgh-dialog-frame" maxWidth={620} label="What happened so far" onDismiss={onClose}>
      <div className="sw-sheet">
        <header>
          <h2>What happened so far</h2>
          <button type="button" className="sw-close" onClick={onClose} aria-label="Close: What happened so far"><X size={22} /></button>
        </header>
        <div className="sw-sheet-body sw-log">
          {turns.map((turn) => {
            const seat = onTurnIn(state, turn);
            return (
              <section key={turn} style={{ '--side': sideColor(seatFaction(state, seat)) } as React.CSSProperties}>
                <h3>Turn {turn}: {personIn(state, seat, reader).low}</h3>
                <ol>{state.log.filter((e) => e.turn === turn).reverse().map((e) => <li key={e.id} data-kind={e.category}>{tell(e.text, state, reader)}</li>)}</ol>
              </section>
            );
          })}
        </div>
      </div>
    </TableDialog>
  );
};
