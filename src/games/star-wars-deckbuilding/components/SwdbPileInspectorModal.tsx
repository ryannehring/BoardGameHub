import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { DeckCardView } from '../CardView';
import { getCardDef } from '../data';
import { getOpponent, getPlayer } from '../engine';
import type { HelpInspectTarget } from '../SwdbHelpCard';
import type { CardInstance, Faction, StarWarsDeckState } from '../types';
import type { PileViewKind } from '../viewHelpers';

export const PileInspectorModal: React.FC<{
  kind: Exclude<PileViewKind, null>;
  state: StarWarsDeckState;
  myFaction: Faction;
  onExpand: (target: NonNullable<HelpInspectTarget>) => void;
  onClose: () => void;
}> = ({ kind, state, myFaction, onExpand, onClose }) => {
  const me = getPlayer(state, myFaction);
  const opp = getOpponent(state, myFaction);

  let title = '';
  let subtitle = '';
  let cards: CardInstance[] = [];

  if (kind === 'my-discard') {
    title = `${me.name} Discard Pile (${me.discard.length})`;
    cards = [...me.discard].reverse();
  } else if (kind === 'my-deck') {
    title = `${me.name} Draw Deck (${me.deck.length})`;
    subtitle = 'Sorted alphabetically so draw order remains hidden.';
    cards = [...me.deck].sort((a, b) =>
      getCardDef(a.defId).name.localeCompare(getCardDef(b.defId).name)
    );
  } else if (kind === 'opp-discard') {
    title = `${opp.name} Discard Pile (${opp.discard.length})`;
    cards = [...opp.discard].reverse();
  } else if (kind === 'galaxy-discard') {
    title = `Galaxy Discard Pile (${state.galaxyDiscard.length})`;
    cards = [...state.galaxyDiscard].reverse();
  } else if (me.exile || opp.exile) {
    const mine = me.exile ?? [];
    const theirs = opp.exile ?? [];
    cards = [...[...mine].reverse(), ...[...theirs].reverse(), ...[...state.exiled].reverse()];
    title = `Exiled Cards (${cards.length})`;
    subtitle = `${me.name}: ${mine.length} · ${opp.name}: ${theirs.length}${
      state.exiled.length > 0 ? ` · Shared: ${state.exiled.length}` : ''
    }. Each player has their own exile pile; yours is listed first.`;
  } else {
    title = `Exiled Cards (${state.exiled.length})`;
    cards = [...state.exiled].reverse();
  }

  return (
    <TableDialog
      className="bgh-dialog-frame"
      maxWidth={820}
      label={title}
      onDismiss={onClose}
    >
      <div className="modal-card">
        <div className="sw-modal-header-row">
          <div>
            <h2 className="modal-title">{title}</h2>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {cards.length === 0 ? (
          <p className="sw-inspector-placeholder">This pile is currently empty.</p>
        ) : (
          <div className="sw-modal-card-grid">
            {cards.map((c) => (
              <DeckCardView
                key={c.uid}
                instance={c}
                variant="compact"
                onExpand={(d, inst) => onExpand({ kind: 'card', def: d, instance: inst })}
              />
            ))}
          </div>
        )}
      </div>
    </TableDialog>
  );
};
