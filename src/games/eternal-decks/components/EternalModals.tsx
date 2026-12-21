import React from 'react';
import { ScrollText, X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { ED_ASSETS } from '../data';
import { EternalHelpCard, type HelpTarget } from '../EternalHelpCard';
import type { EternalState } from '../types';
import { WoodblockCard } from './EternalCardVisuals';

interface EternalModalsProps {
  game: EternalState | null;
  helpTarget: HelpTarget | null;
  setHelpTarget: (target: HelpTarget | null) => void;
  showDiscard: boolean;
  setShowDiscard: (show: boolean) => void;
  zoomBoard: boolean;
  setZoomBoard: (show: boolean) => void;
  showLog: boolean;
  setShowLog: (show: boolean) => void;
}

export const EternalModals: React.FC<EternalModalsProps> = ({
  game,
  helpTarget,
  setHelpTarget,
  showDiscard,
  setShowDiscard,
  zoomBoard,
  setZoomBoard,
  showLog,
  setShowLog,
}) => (
  <>
    {helpTarget && (
      <EternalHelpCard
        target={helpTarget}
        game={game}
        onSelectTarget={setHelpTarget}
        onClose={() => setHelpTarget(null)}
      />
    )}

    {showDiscard && game && (
      <TableDialog
        className="bgh-dialog-frame"
        maxWidth={660}
        label="Shared discard pile"
        onDismiss={() => setShowDiscard(false)}
      >
        <div className="ed-modal-card" style={{ width: 'min(660px, calc(100vw - 32px))' }}>
          <div className="ed-modal-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong className="font-display" style={{ fontSize: 19, color: '#f2d48a' }}>
              Shared Discard Pile ({game.discard.length} cards)
            </strong>
            <button type="button" className="ed-btn ed-modal-close" aria-label="Close discard pile" onClick={() => setShowDiscard(false)}>
              <X size={15} />
            </button>
          </div>
          {game.discard.length === 0 ? (
            <div style={{ fontSize: 13, color: '#94a3b8' }}>No cards have been discarded yet.</div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[...game.discard].reverse().map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="ed-discard-card"
                  style={{ width: 82, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  onClick={() => {
                    setShowDiscard(false);
                    setHelpTarget({ kind: 'card', card });
                  }}
                >
                  <WoodblockCard card={card} />
                </button>
              ))}
            </div>
          )}
        </div>
      </TableDialog>
    )}

    {zoomBoard && (
      <TableDialog
        className="bgh-dialog-frame"
        maxWidth={860}
        label="Official Eternal Decks Ouroboros Board"
        onDismiss={() => setZoomBoard(false)}
      >
        <div className="ed-modal-card" style={{ width: 'min(860px, calc(100vw - 32px))' }}>
          <div className="ed-modal-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong className="font-display" style={{ fontSize: 19, color: '#f2d48a' }}>
              Official Eternal Decks Ouroboros Board
            </strong>
            <button type="button" className="ed-btn ed-modal-close" aria-label="Close board preview" onClick={() => setZoomBoard(false)}>
              <X size={15} />
            </button>
          </div>
          <img
            src={ED_ASSETS.board}
            alt="Eternal Decks Official Board"
            style={{ width: '100%', maxHeight: '76dvh', objectFit: 'contain', borderRadius: 8 }}
          />
        </div>
      </TableDialog>
    )}

    {/* SLIDE-OVER RIGHT-HAND CHRONICLE LOG DRAWER */}
    {showLog && game && (
      <div
        className="ed-drawer-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Table Chronicle Log"
        onClick={() => setShowLog(false)}
      >
        <aside className="ed-drawer" onClick={(e) => e.stopPropagation()}>
          <div className="ed-drawer-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ScrollText size={16} color="#f2d48a" />
              <strong className="font-display" style={{ fontSize: 17, color: '#f2d48a' }}>
                Table Chronicle
              </strong>
              <span className="ed-log-count">{game.log.length}</span>
            </div>
            <button
              type="button"
              className="ed-btn ed-modal-close"
              aria-label="Close chronicle log"
              onClick={() => setShowLog(false)}
            >
              <X size={15} />
            </button>
          </div>
          <div className="ed-drawer-list">
            {game.log.map((line, i) => (
              <div key={i} className={`ed-log-entry${i === 0 ? ' is-latest' : ''}`}>
                <span className="ed-log-index" style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8', marginRight: 6 }}>
                  #{game.log.length - i}
                </span>
                {line}
              </div>
            ))}
          </div>
        </aside>
      </div>
    )}
  </>
);
