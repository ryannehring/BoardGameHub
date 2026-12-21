import React from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { FOTF_ASSETS } from '../assets';
import { EVENT_CARDS, HAND_LIMIT, REGIONS, SYMBOL_META } from '../data';
import type { InspectTarget } from '../FateHelpCard';
import type {
  CharacterId,
  FateAction,
  FateGameState,
  LocationDef,
  SymbolType,
} from '../types';
import type { TargetingMode } from '../viewHelpers';

export interface FateHandDockProps {
  gameState: FateGameState;
  curSeat: FateGameState['players'][number];
  curCharId: CharacterId;
  curLocDef: LocationDef;
  handOpen: boolean;
  setHandOpen: React.Dispatch<React.SetStateAction<boolean>>;
  canActLocally: boolean;
  canPrepareHere: boolean;
  setInspectTarget: React.Dispatch<React.SetStateAction<InspectTarget | null>>;
  setTargeting: React.Dispatch<React.SetStateAction<TargetingMode>>;
  dispatchAction: (action: FateAction) => void;
}

export const FateHandDock: React.FC<FateHandDockProps> = ({
  gameState,
  curSeat,
  curCharId,
  curLocDef,
  handOpen,
  setHandOpen,
  canActLocally,
  canPrepareHere,
  setInspectTarget,
  setTargeting,
  dispatchAction,
}) => (
  <section className={`fotf-hand-dock${handOpen ? ' is-open' : ' is-tucked'}`} aria-label="Player hand and tokens">
    <div className="fotf-hand-dock-head">
      <div className="fotf-hand-dock-left">
        <button
          type="button"
          className="fotf-hand-toggle-btn"
          onClick={() => setHandOpen((o) => !o)}
        >
          {handOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          <strong>{curSeat.name}’s Hand ({curSeat.hand.length}/{HAND_LIMIT})</strong>
          <kbd>H</kbd>
        </button>
        <div className="fotf-dock-tokens">
          {(['friendship', 'valor', 'cloak', 'ring'] as SymbolType[]).map((sym) => (
            <span key={sym} className="fotf-dock-tok-pill" title={SYMBOL_META[sym].desc}>
              <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
              <span>{SYMBOL_META[sym].label}:</span>
              <strong>{curSeat.tokens[sym]}</strong>
            </span>
          ))}
        </div>
      </div>
      <span className="fotf-muted fotf-hide-sm">
        Arrows/Tab: Focus Board · Enter: Confirm · ? Hotkeys
      </span>
    </div>

    {handOpen && (
      <div className="fotf-hand-row">
        {curSeat.hand.length === 0 ? (
          <div className="fotf-empty-hand">No cards in hand — draw 2 cards at the end of your actions.</div>
        ) : (
          curSeat.hand.map((card) => {
            const isEvent = card.kind === 'event';
            const evDef = card.eventId ? EVENT_CARDS[card.eventId] : null;
            const canUseEvent =
              isEvent && canActLocally && !gameState.pendingPrompt && gameState.status === 'playing';
            const canPrepareCard =
              card.kind === 'region' && canPrepareHere;

            return (
              <div
                key={card.uid}
                className={`fotf-card${isEvent ? ' is-event' : ''}`}
                style={
                  card.region
                    ? ({ ['--card-accent' as string]: REGIONS[card.region].color } as React.CSSProperties)
                    : undefined
                }
              >
                <div className="fotf-card-top">
                  <span className="fotf-card-kind">
                    {isEvent ? 'FREE EVENT' : card.region ? REGIONS[card.region].name.toUpperCase() : 'CARD'}
                  </span>
                  <button
                    type="button"
                    className="fotf-card-info-btn"
                    onClick={() => setInspectTarget({ kind: 'card', card })}
                    aria-label={`Inspect ${card.title}`}
                    title="Inspect card"
                  >
                    <Info size={12} />
                  </button>
                </div>

                <div className="fotf-card-title">{card.title}</div>

                <div className="fotf-card-symbols">
                  {card.symbols.map((sym, idx) => (
                    <span key={`${sym}-${idx}`} className="fotf-card-sym-chip">
                      <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                      {SYMBOL_META[sym].short}
                    </span>
                  ))}
                </div>

                <div className="fotf-card-actions">
                  {isEvent ? (
                    <button
                      type="button"
                      className="fotf-card-cta is-event-cta"
                      disabled={!canUseEvent}
                      onClick={() => {
                        if (!evDef || !card.eventId) return;
                        if (evDef.needsLocation) {
                          setTargeting({
                            kind: 'event',
                            playerIndex: curSeat.index,
                            cardUid: card.uid,
                            eventId: card.eventId,
                          });
                        } else {
                          dispatchAction({
                            type: 'PLAY_EVENT',
                            playerIndex: curSeat.index,
                            cardUid: card.uid,
                          });
                        }
                      }}
                    >
                      Play Event (0 Act)
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="fotf-card-cta"
                      disabled={!canPrepareCard}
                      title={canPrepareCard ? 'Prepare this card at your Haven for tokens' : 'Travel to a Friendly Haven to Prepare'}
                      onClick={() =>
                        dispatchAction({
                          type: 'PREPARE',
                          characterId: curCharId,
                          cardUid: card.uid,
                        })
                      }
                    >
                      {card.region === curLocDef.region && canPrepareCard
                        ? 'Prepare (+Bonus!)'
                        : 'Prepare Token'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    )}
  </section>
);
