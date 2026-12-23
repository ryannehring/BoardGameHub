import React from 'react';
import { Shield, X } from 'lucide-react';
import { RollingCustomDie } from '../../../hub/animations';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../../hub/CombatCutsceneShell';
import {
  getHothCardImage,
  HOTH_DIE_FACE_IMG,
  HOTH_REF_TERRAIN_IMG,
  HOTH_REF_UNITS_IMG,
} from '../hothAssets';
import {
  cardDef,
  cardLabel,
  RULE_LINES,
  type DieFace,
  type HothState,
  type Side,
} from '../hothEngine';
import {
  ALL_HOTH_DIE_FACES,
  type EvaluatedHothDie,
  type HothClashData,
} from '../viewHelpers';

interface HothModalsProps {
  state: HothState;
  dockOwnerName: string;
  dockSide: Side;
  dockDiscard: string[];
  covered: boolean;
  showDiscardModal: boolean;
  zoomCard: { side: Side; uid: string } | null;
  showBattleClashCutscene: boolean;
  hothClashData: HothClashData | null;
  clashPeekBoard: boolean;
  evaluatedDice: EvaluatedHothDie[];
  rollStage: 'idle' | 'rolling' | 'highlighting' | 'done';
  activeDieIdx: number;
  fullRollAnimKey: string | null;
  showHotkeys: boolean;
  hotkeys: HotkeySpec[];
  showHelp: boolean;
  helpTab: 'summary' | 'terrain' | 'units';
  renderCommandCardTile: (
    side: Side,
    uid: string,
    opts: { onClick: () => void }
  ) => React.ReactNode;
  onCloseDiscardModal: () => void;
  onSetZoomCard: (card: { side: Side; uid: string } | null) => void;
  onToggleClashPeek: () => void;
  onDisableCutscenes: () => void;
  onCloseBattleClash: () => void;
  onCloseHotkeys: () => void;
  onCloseHelp: () => void;
  onSetHelpTab: (tab: 'summary' | 'terrain' | 'units') => void;
}

export const HothModals: React.FC<HothModalsProps> = ({
  state,
  dockOwnerName,
  dockSide,
  dockDiscard,
  covered,
  showDiscardModal,
  zoomCard,
  showBattleClashCutscene,
  hothClashData,
  clashPeekBoard,
  evaluatedDice,
  rollStage,
  activeDieIdx,
  fullRollAnimKey,
  showHotkeys,
  hotkeys,
  showHelp,
  helpTab,
  renderCommandCardTile,
  onCloseDiscardModal,
  onSetZoomCard,
  onToggleClashPeek,
  onDisableCutscenes,
  onCloseBattleClash,
  onCloseHotkeys,
  onCloseHelp,
  onSetHelpTab,
}) => (
  <>
    {/* DISCARD PILE INSPECTOR MODAL */}
    {showDiscardModal && !covered && dockDiscard.length > 0 && (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Discard Pile"
        onClick={onCloseDiscardModal}
      >
        <div
          className="modal-card"
          style={{ maxWidth: 660, maxHeight: '85dvh', overflowY: 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ color: '#e0f2fe', fontSize: 16 }}>
              {dockOwnerName} — Discard Pile ({dockDiscard.length})
            </strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Close discard pile"
              onClick={onCloseDiscardModal}
            >
              <X size={15} />
            </button>
          </div>
          <div className="hoth-hand-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))' }}>
            {[...dockDiscard].reverse().map((uid) =>
              renderCommandCardTile(dockSide, uid, {
                onClick: () => onSetZoomCard({ side: dockSide, uid }),
              })
            )}
          </div>
        </div>
      </div>
    )}

    {/* ENLARGED CARD INSPECTOR MODAL */}
    {zoomCard && (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`Inspect ${cardLabel(zoomCard.uid).name}`}
        onClick={() => onSetZoomCard(null)}
      >
        <div className="modal-card hoth-zoom-modal" style={{ maxWidth: 380, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong style={{ color: '#fde68a', fontSize: 17 }}>{cardLabel(zoomCard.uid).name}</strong>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Close card inspector"
              onClick={() => onSetZoomCard(null)}
            >
              <X size={15} />
            </button>
          </div>
          <img
            src={getHothCardImage(zoomCard.side, cardDef(zoomCard.uid).id)}
            alt={cardLabel(zoomCard.uid).name}
            style={{ width: '100%', borderRadius: 10, border: '2px solid rgba(250,204,21,0.55)', marginBottom: 10 }}
          />
          <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1', lineHeight: 1.45 }}>
            {cardLabel(zoomCard.uid).text}
          </p>
        </div>
      </div>
    )}

    {/* BATTLE CLASH CUTSCENE POP-UP (with RollingCustomDie + Peek Board + Cutscenes Toggle) */}
    {showBattleClashCutscene && state.lastRoll && hothClashData && (
      <CombatCutsceneModal
        kicker={`BATTLE OF HOTH · ${state.lastRoll.faces.length} COMBAT ${state.lastRoll.faces.length === 1 ? 'DIE' : 'DICE'}`}
        title={`${state.lastRoll.attackerName} ${state.lastRoll.attackerName.endsWith('s') ? 'fire' : 'fires'} on ${state.lastRoll.targetName}`}
        subtitle={
          state.lastRoll.eliminated
            ? `${state.lastRoll.targetName} eliminated from the Hoth snowfield!`
            : `${state.lastRoll.hits} Hit${state.lastRoll.hits === 1 ? '' : 's'}${
                state.lastRoll.retreats > 0
                  ? ` · ${state.lastRoll.retreats} Retreat${state.lastRoll.retreats === 1 ? '' : 's'}`
                  : ''
              }`
        }
        accentColor={hothClashData.atkSide === 'rebel' ? '#f97316' : '#38bdf8'}
        peekBoard={clashPeekBoard}
        onTogglePeek={onToggleClashPeek}
        onDisableCutscenes={onDisableCutscenes}
        onClose={onCloseBattleClash}
        leftSide={{
          roleLabel: hothClashData.atkSide === 'rebel' ? 'REBEL ATTACKER' : 'IMPERIAL ATTACKER',
          name: state.lastRoll.attackerName,
          accentColor: hothClashData.atkSide === 'rebel' ? '#fb923c' : '#38bdf8',
          imageUrl: hothClashData.atkImg,
          imageFit: 'contain',
          badgeText: `${state.lastRoll.faces.length} ${state.lastRoll.faces.length === 1 ? 'Die' : 'Dice'}`,
          stats: [
            { label: 'Hits', value: `${state.lastRoll.hits}`, tone: state.lastRoll.hits > 0 ? 'gold' : 'neutral' },
            ...(state.lastRoll.retreats > 0
              ? [{ label: 'Retreats', value: `${state.lastRoll.retreats}`, tone: 'good' as const }]
              : []),
          ],
        }}
        rightSide={{
          roleLabel: hothClashData.defSide === 'rebel' ? 'REBEL DEFENDER' : 'IMPERIAL DEFENDER',
          name: state.lastRoll.targetName,
          accentColor: hothClashData.defSide === 'rebel' ? '#fb923c' : '#38bdf8',
          imageUrl: hothClashData.defImg,
          imageFit: 'contain',
          hpBar:
            hothClashData.defMax > 0
              ? {
                  before: hothClashData.defBefore,
                  after: hothClashData.defAfter,
                  max: hothClashData.defMax,
                  label: 'Figures Remaining',
                }
              : undefined,
          stamp: state.lastRoll.eliminated
            ? { text: 'ELIMINATED', tone: 'destroyed' }
            : state.lastRoll.hits === 0 && state.lastRoll.retreats === 0
            ? { text: 'UNSCATHED', tone: 'shield' }
            : undefined,
        }}
        centerBadge={{
          primary: state.lastRoll.eliminated
            ? 'UNIT DESTROYED'
            : state.lastRoll.hits > 0
            ? `${state.lastRoll.hits} HIT${state.lastRoll.hits === 1 ? '' : 'S'}`
            : 'NO HITS',
          secondary:
            state.lastRoll.retreats > 0
              ? `${state.lastRoll.retreats} Retreat${state.lastRoll.retreats === 1 ? '' : 's'}`
              : undefined,
          tone: state.lastRoll.hits > 0 || state.lastRoll.eliminated ? 'danger' : 'info',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', padding: '4px 0' }}>
          {evaluatedDice.map((die, index) => {
            const isEvaluated =
              rollStage === 'done' || (rollStage === 'highlighting' && index <= activeDieIdx);
            const isSpotlight = rollStage === 'highlighting' && index === activeDieIdx;
            const isDimmed =
              (rollStage === 'highlighting' && index > activeDieIdx) ||
              (rollStage === 'done' && die.outcome === 'miss');
            return (
              <RollingCustomDie<DieFace>
                key={`modal_${fullRollAnimKey}_${index}`}
                value={die.face}
                allFaces={ALL_HOTH_DIE_FACES}
                faceImages={HOTH_DIE_FACE_IMG}
                rollKey={fullRollAnimKey ?? ''}
                durationMs={620}
                delayMs={index * 75}
                size={48}
                outcome={isEvaluated ? die.outcome : 'pending'}
                outcomeLabel={isEvaluated ? die.badge : null}
                spotlight={isSpotlight}
                dimmed={isDimmed}
                title={`${die.faceTitle}: ${die.explanation}`}
              />
            );
          })}
        </div>
      </CombatCutsceneModal>
    )}

    {showHotkeys && (
      <HotkeysGuideModal
        title="Battle of Hoth — Keyboard Hotkeys"
        subtitle="Command units, trigger attacks, and toggle Battle Cutscenes straight from the keyboard."
        accentColor="#38bdf8"
        shortcuts={hotkeys}
        onClose={onCloseHotkeys}
      />
    )}

    {/* OFFICIAL RULES & REFERENCE CHARTS MODAL */}
    {showHelp && (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Battle of Hoth Tactical Reference"
        onClick={onCloseHelp}
      >
        <div
          className="modal-card hoth-ref-modal"
          style={{ maxWidth: 760, maxHeight: '88dvh', overflowY: 'auto' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 className="modal-title" style={{ margin: 0 }}>
              <Shield size={16} style={{ display: 'inline', marginRight: 6 }} />
              Battle of Hoth — Tactical Reference
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Close tactical reference"
              onClick={onCloseHelp}
            >
              <X size={15} />
            </button>
          </div>

          <div style={{ display: 'flex', gap: 7, marginBottom: 12 }}>
            <button
              type="button"
              className={`btn btn-sm ${helpTab === 'summary' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onSetHelpTab('summary')}
            >
              Turn &amp; Mission Briefing
            </button>
            <button
              type="button"
              className={`btn btn-sm ${helpTab === 'terrain' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onSetHelpTab('terrain')}
            >
              Official Terrain Chart
            </button>
            <button
              type="button"
              className={`btn btn-sm ${helpTab === 'units' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onSetHelpTab('units')}
            >
              Official Unit Chart
            </button>
          </div>

          {helpTab === 'summary' && (
            <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(14,116,144,0.2)', border: '1px solid rgba(125,211,252,0.4)', marginBottom: 10 }}>
                <strong style={{ color: '#fde68a' }}>{state.scenarioName}:</strong> {state.briefing}
              </div>
              {RULE_LINES.map((line) => (
                <p key={line} style={{ margin: '0 0 7px' }}>
                  • {line}
                </p>
              ))}
            </div>
          )}

          {helpTab === 'terrain' && (
            <img
              className="hoth-ref-chart"
              src={HOTH_REF_TERRAIN_IMG}
              alt="Official Battle of Hoth Terrain Reference"
              style={{ width: '100%', borderRadius: 10, border: '1px solid rgba(125,211,252,0.4)' }}
            />
          )}

          {helpTab === 'units' && (
            <img
              className="hoth-ref-chart"
              src={HOTH_REF_UNITS_IMG}
              alt="Official Battle of Hoth Units Reference"
              style={{ width: '100%', borderRadius: 10, border: '1px solid rgba(125,211,252,0.4)' }}
            />
          )}
        </div>
      </div>
    )}
  </>
);
