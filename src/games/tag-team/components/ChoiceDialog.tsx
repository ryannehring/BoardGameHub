import React from 'react';
import { Eye } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { FEY_FOLK, FIGHTERS } from '../fighters';
import { describeTreeActions, legalTreeMoves, MERLIN_TREE, TREE_BRANCH_LABEL, TREE_NODES } from '../merlinTree';
import { capital, feyOptions, nameOf } from '../tagTeamEngine';
import type { TagTeamState } from '../types';
import type { Side } from '../viewHelpers';

export interface Choice { id: string; title: string; text: string; /** Why it cannot be chosen. */ no?: string }

/** What the fight waits for: who of the Fey Folk comes in, or where Merlin's marker goes. */
export function choicesFor(state: TagTeamState): Choice[] {
  const { pendingFey, pendingKnowledge } = state;
  if (pendingFey) {
    const { fighters } = state.players[pendingFey.side];
    return feyOptions(fighters[pendingFey.fighterIdx]).map((i) => {
      const { name, health, gives } = FEY_FOLK[i];
      const partner = fighters[pendingFey.fighterIdx === 0 ? 1 : 0].fighterId;
      return { id: String(i), title: capital(name), text: `${health} health. ${gives === 'self' ? 'The Fey Folk get 1 Power.' : `${capital(nameOf(partner))} gets 1 Power.`}` };
    });
  }
  if (!pendingKnowledge) return [];
  const merlin = state.players[pendingKnowledge.side].fighters[pendingKnowledge.fighterIdx];
  const markers = merlin.treeMarkers ?? [];
  const legal = legalTreeMoves(markers, merlin.treeActive ?? null);
  const from = markers[merlin.treeActive ?? -1];
  return MERLIN_TREE.filter((n) => n.parent === from).map((n) => ({
    id: n.id,
    title: n.branch ? capital(`the ${TREE_BRANCH_LABEL[n.branch]}`) : n.id === 'up' ? 'Up into the tree' : 'Down to the roots',
    text: n.branch
      ? `${capital(describeTreeActions(n.actions))}.${n.end ? ' The end of the branch: 1 Power, and his next marker starts.' : ''}`
      : `Nothing yet. From there he can go on to ${n.id === 'up' ? 'healing and blocking' : 'attacks and damage'}.`,
    ...(legal.includes(n.id) ? {} : { no: n.branch ? 'Another marker is in this branch already.' : 'All branches up there are taken.' }),
  }));
}

interface ChoiceDialogProps {
  state: TagTeamState;
  side: Side;
  title: string;
  choices: readonly Choice[];
  onChoose: (id: string) => void;
  onPeek: () => void;
}

export const ChoiceDialog: React.FC<ChoiceDialogProps> = ({ state, side, title, choices, onChoose, onPeek }) => {
  const fey = Boolean(state.pendingFey);
  const merlin = state.players[side].fighters.find((f) => f.fighterId === 'merlin');
  return (
    <div className="tc-theme" data-theme="arena">
      <TableDialog label={title} onDismiss={onPeek} maxWidth={fey ? 560 : 820} className="bgh-dialog tc-dialog tt-choice">
        <header><h2>{title}</h2></header>
        <p>{fey
          ? 'Whoever comes in brings a gift. When this one falls, you choose the next.'
          : '“Activate the Trees” does everything his markers stand on. A marker never goes back.'}</p>
        <div className="tt-choice-cols">
          {!fey && merlin && (
            <span className="tt-tree-art">
              <img src={FIGHTERS.merlin.boardBackUrl} alt="Merlin’s tree" />
              {merlin.treeMarkers?.map((id, i) => TREE_NODES[id] && (
                <span key={i} className={`tt-tree-marker${i === merlin.treeActive ? ' is-active' : ''}`} style={{ left: `${TREE_NODES[id].x}%`, top: `${TREE_NODES[id].y}%` }} />
              ))}
              {choices.map((c, i) => !c.no && <span key={c.id} className="tt-tree-dot" style={{ left: `${TREE_NODES[c.id].x}%`, top: `${TREE_NODES[c.id].y}%` }}>{i + 1}</span>)}
            </span>
          )}
          <div className="tt-choice-list">
            {choices.map((c, i) => (
              <button key={c.id} type="button" disabled={Boolean(c.no)} onClick={() => onChoose(c.id)}>
                {fey ? <span className="tt-fey-face" data-fey={c.id} aria-hidden="true" /> : <i aria-hidden="true">{i + 1}</i>}
                <span><b>{c.title}</b>{c.no ?? c.text}</span>
              </button>
            ))}
          </div>
        </div>
        <footer><button type="button" onClick={onPeek}><Eye size={18} /> Peek Board</button></footer>
      </TableDialog>
    </div>
  );
};
