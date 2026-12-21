import React from 'react';
import { ScrollText, X } from 'lucide-react';
import type { PatchworkState } from '../types';

export interface PatchworkChronicleProps {
  log: PatchworkState['log'];
  onClose: () => void;
}

export const PatchworkChronicle: React.FC<PatchworkChronicleProps> = ({
  log,
  onClose,
}) => (
  <aside
    className="pw-chronicle-drawer"
    role="dialog"
    aria-modal="false"
    aria-label="Patchwork Chronicle Log"
  >
    <div className="pw-chronicle-head">
      <strong>
        <ScrollText size={15} /> Stitch Chronicle
      </strong>
      <button
        type="button"
        className="pw-icon-close"
        onClick={onClose}
        aria-label="Close chronicle log"
      >
        <X size={16} />
      </button>
    </div>
    <div className="pw-chronicle-list">
      {[...log].reverse().map((entry) => (
        <div
          key={entry.id}
          className={`pw-log-entry tone-${entry.tone ?? 'normal'}`}
        >
          <span className="pw-log-turn">T{entry.turn}</span>
          <p>{entry.text}</p>
        </div>
      ))}
    </div>
  </aside>
);
