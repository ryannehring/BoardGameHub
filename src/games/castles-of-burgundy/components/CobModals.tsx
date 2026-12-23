import React from 'react';
import { Trophy } from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal } from '../../../hub/CombatCutsceneShell';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import {
  chooseShieldPlayer,
  describeTile,
  getPhaseLetter,
  getPlayer,
  getShieldWorkerCost,
  resolveCrane,
  resolveGeese,
  resolveShieldTribute,
  resolveShipChooseColor,
  resolveStorageReplace,
  resolveStorageTrim,
  takeShield,
} from '../cobEngine';
import { ExpansionPrompt, ShieldPlayerDialog, ShieldTakeModal } from '../CobExpansions';
import {
  DieFaceSvg,
  GoodsCrateBadge,
  HexTileSvg,
  IconHelpModal,
  type InspectorTarget,
  ResourceInspectorModal,
  SilverlingTokenIcon,
  WorkerTokenIcon,
} from '../CobIcons';
import { GOODS_META } from '../data';
import type { CobGameState, CobPlayerState } from '../types';
import {
  COB_HOTKEYS,
  COB_TV_HOTKEYS,
  type CobClashEvent,
  type PendingStorageWarn,
  type PieceAction,
  type RoundAnimState,
} from '../viewHelpers';

export interface CobModalsProps {
  isTv: boolean;
  gameState: CobGameState;
  activePlayer: CobPlayerState;
  actingPlayer: CobPlayerState;
  canControlNow: boolean;
  notYourTurnReason: string;
  mutateShared: (fn: (s: CobGameState) => CobGameState) => void;
  storageFullWarn: PendingStorageWarn | null;
  setStorageFullWarn: (w: PendingStorageWarn | null) => void;
  isStorageReplace: boolean;
  clashEvent: CobClashEvent | null;
  setClashEvent: (e: CobClashEvent | null) => void;
  clashPeek: boolean;
  setClashPeek: React.Dispatch<React.SetStateAction<boolean>>;
  cutscenesEnabled: boolean;
  setCutscenesEnabled: (v: boolean) => void;
  choosingShieldPlayer: boolean;
  setChoosingShieldPlayer: (v: boolean) => void;
  shieldPick: { depot: 1 | 2 | 3 | 4 | 5 | 6; shieldId: string } | null;
  setShieldPick: (p: { depot: 1 | 2 | 3 | 4 | 5 | 6; shieldId: string } | null) => void;
  needsSeatClaim: boolean;
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  handleExitToSetup: () => void;
  onBackHome: () => void;
  roundAnim: RoundAnimState | null;
  flightOriginRef: React.RefObject<HTMLDivElement | null>;
  showHotkeys: boolean;
  setShowHotkeys: (v: boolean) => void;
  showHelp: boolean;
  setShowHelp: (v: boolean) => void;
  inspectorTarget: InspectorTarget | null;
  closeInspector: () => void;
  touchAction: PieceAction | null;
}

export const CobModals: React.FC<CobModalsProps> = ({
  isTv,
  gameState,
  activePlayer,
  actingPlayer,
  canControlNow,
  notYourTurnReason,
  mutateShared,
  storageFullWarn,
  setStorageFullWarn,
  isStorageReplace,
  clashEvent,
  setClashEvent,
  clashPeek,
  setClashPeek,
  cutscenesEnabled,
  setCutscenesEnabled,
  choosingShieldPlayer,
  setChoosingShieldPlayer,
  shieldPick,
  setShieldPick,
  needsSeatClaim,
  lan,
  handleExitToSetup,
  onBackHome,
  roundAnim,
  flightOriginRef,
  showHotkeys,
  setShowHotkeys,
  showHelp,
  setShowHelp,
  inspectorTarget,
  closeInspector,
  touchAction,
}) => {
  return (
    <>
      {/* PRE-GRAB STORAGE FULL WARNING POPUP */}
      {storageFullWarn && !isStorageReplace && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 112 }}
          onClick={() => setStorageFullWarn(null)}
        >
          <div
            className="cob-parchment-panel"
            style={{ width: '92%', maxWidth: 520, padding: 20 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cob-storage-warn-title"
          >
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 id="cob-storage-warn-title" className="font-display" style={{ margin: 0, fontSize: 19 }}>
                Storage Full (3/3) — Discard Warning
              </h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#3b2412', lineHeight: 1.45 }}>
              All 3 of your estate storage slots are already full. Grabbing{' '}
              <strong style={{ color: '#6d141c' }}>{describeTile(storageFullWarn.tile)}</strong>{' '}
              ({storageFullWarn.actionSummary}) will force you to <strong>discard 1 stored tile</strong>.
              Are you sure you want to grab it?
            </p>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 18,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <div
                className="cob-parchment-inset"
                style={{
                  padding: '10px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#7a1520', textTransform: 'uppercase' }}>
                  Incoming 4th Tile
                </span>
                <HexTileSvg tile={storageFullWarn.tile} size={68} selected />
                <span style={{ fontSize: 11, fontWeight: 700, color: '#3b2412', maxWidth: 130, textAlign: 'center' }}>
                  {describeTile(storageFullWarn.tile)}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#6b4c2e', textTransform: 'uppercase' }}>
                  Current Storage (3/3)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {actingPlayer.storage.map((st, idx) => (
                    <div
                      key={idx}
                      className="cob-parchment-inset"
                      style={{
                        padding: 6,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      {st && <HexTileSvg tile={st} size={50} />}
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#6b4c2e' }}>
                        Slot {idx + 1}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="cob-btn-parchment"
                onClick={() => setStorageFullWarn(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cob-btn-burgundy"
                onClick={() => {
                  const run = storageFullWarn.confirm;
                  setStorageFullWarn(null);
                  run();
                }}
              >
                Yes, Grab &amp; Choose Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STORAGE FULL REPLACEMENT MODAL */}
      {isStorageReplace && gameState.pending?.type === 'storage_replace' && (
        <div className="modal-backdrop" style={{ zIndex: 110 }}>
          <div className="cob-parchment-panel" style={{ width: '92%', maxWidth: 500, padding: 20 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 19 }}>Storage Full (3/3)</h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#3b2412' }}>
              Choose which stored tile to discard so you can keep{' '}
              <strong style={{ color: '#6d141c' }}>
                {describeTile(gameState.pending.incomingTile)}
              </strong>
              :
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
              <HexTileSvg tile={gameState.pending.incomingTile} size={76} selected />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 14 }}>
              {actingPlayer.storage.map((st, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="cob-parchment-inset"
                  style={{ padding: 10, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}
                  onClick={() =>
                    mutateShared((s) => resolveStorageReplace(s, actingPlayer.id, idx))
                  }
                >
                  {st && <HexTileSvg tile={st} size={58} />}
                  <span style={{ fontSize: 11, color: '#7a1520', fontWeight: 800 }}>
                    Replace Slot {idx + 1}
                  </span>
                </button>
              ))}
            </div>
            <div style={{ textAlign: 'right' }}>
              <button
                type="button"
                className="cob-btn-parchment"
                onClick={() =>
                  mutateShared((s) => resolveStorageReplace(s, actingPlayer.id, 'discard_new'))
                }
              >
                Discard Incoming Tile Instead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPANSION PROMPTS */}
      {canControlNow && gameState.pending && !clashEvent && (
        <ExpansionPrompt
          state={gameState}
          pending={gameState.pending}
          onCrane={(b) => mutateShared((s) => resolveCrane(s, actingPlayer.id, b))}
          onGeese={(a) => mutateShared((s) => resolveGeese(s, actingPlayer.id, a))}
          onShipColor={(c) => mutateShared((s) => resolveShipChooseColor(s, actingPlayer.id, c))}
          onShieldPlayer={(id) => mutateShared((s) => chooseShieldPlayer(s, actingPlayer.id, id))}
          onTribute={(keep, workers) =>
            mutateShared((s) => resolveShieldTribute(s, actingPlayer.id, keep, workers))
          }
          onTrim={(i) => mutateShared((s) => resolveStorageTrim(s, actingPlayer.id, i))}
        />
      )}
      {choosingShieldPlayer && canControlNow && (
        <ShieldPlayerDialog
          state={gameState}
          playerId={actingPlayer.id}
          onLater={() => setChoosingShieldPlayer(false)}
          onPick={(id) => {
            setChoosingShieldPlayer(false);
            mutateShared((s) => chooseShieldPlayer(s, actingPlayer.id, id));
          }}
        />
      )}
      {(() => {
        const shield = shieldPick && gameState.depots[shieldPick.depot].shields?.find((s) => s.id === shieldPick.shieldId);
        if (!shieldPick || !shield) return null;
        return (
          <ShieldTakeModal
            shield={shield}
            depot={shieldPick.depot}
            player={activePlayer}
            workerCost={canControlNow ? getShieldWorkerCost(gameState, activePlayer.id, shieldPick.depot) : null}
            blockedReason={
              !canControlNow
                ? notYourTurnReason
                : gameState.pending
                ? 'Finish the bonus action first.'
                : 'Taking a Shield needs both of your dice unspent.'
            }
            onTake={(hexId) => {
              setShieldPick(null);
              mutateShared((s) => takeShield(s, activePlayer.id, shieldPick.depot, shield.id, hexId));
            }}
            onClose={() => setShieldPick(null)}
          />
        );
      })()}

      {/* LAN SEAT CLAIM MODAL */}
      {needsSeatClaim && (
        <div className="modal-backdrop" style={{ zIndex: 115 }}>
          <div className="cob-parchment-panel" style={{ width: '92%', maxWidth: 460, padding: 20 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '8px 14px', marginBottom: 12 }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 19 }}>Claim Your Estate Seat</h2>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13 }}>
              Select which player you control in room <strong>{lan.roomId}</strong>:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {gameState.players.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="cob-btn-burgundy"
                  onClick={() => lan.claimSeat(p.id, true)}
                >
                  Play as {p.name} ({p.vp} VP)
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ENDGAME SCORE BREAKDOWN MODAL */}
      {gameState.gameOver && gameState.finalScores && (
        <div className="modal-backdrop" style={{ zIndex: 118 }}>
          <div className="cob-parchment-panel cob-final" style={{ width: '94%', maxWidth: 740, padding: 22 }}>
            <div className="cob-burgundy-ribbon" style={{ padding: '14px 18px', textAlign: 'center', marginBottom: 16 }}>
              <Trophy size={32} color="#fde047" style={{ marginBottom: 4 }} />
              <h2 className="font-display" style={{ margin: '0 0 4px', fontSize: 26 }}>
                Final Estate Scoring
              </h2>
              <p style={{ margin: 0, fontSize: 14, color: '#fef08a', fontWeight: 700 }}>
                Winner:{' '}
                {gameState.winnerIds
                  .map((id) => getPlayer(gameState, id).name)
                  .join(' & ')}
                !
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
              {gameState.finalScores.map((sc, idx) => (
                <div
                  key={sc.playerId}
                  className="cob-parchment-inset"
                  style={{
                    padding: 12,
                    borderColor: idx === 0 ? '#8c1b27' : '#ad844f',
                    borderWidth: idx === 0 ? 2 : 1.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 16 }}>
                      <span>#{idx + 1}</span>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: sc.color }} />
                      {sc.name}
                    </span>
                    <strong style={{ fontSize: 22, color: '#6d141c' }}>{sc.totalVp} VP</strong>
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: '#452b15' }}>
                    <span>In-Game: <strong>{sc.inGameVp}</strong></span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <SilverlingTokenIcon size={15} /> Silverlings: <strong>+{sc.silverVp}</strong>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <WorkerTokenIcon size={16} /> Workers/2: <strong>+{sc.workerVp}</strong>
                    </span>
                    <span>Unsold Goods: <strong>+{sc.unsoldGoodsVp}</strong></span>
                    <span>Knowledge: <strong>+{sc.knowledgeVp}</strong></span>
                    {gameState.expansions?.shields && (
                      <span>Shields: <strong>+{sc.shieldVp ?? 0}</strong></span>
                    )}
                    <span style={{ color: '#785a3a' }}>({sc.emptyEstateHexes} empty hexes)</span>
                  </div>
                  {sc.knowledgeDetails.length > 0 && (
                    <div style={{ marginTop: 4, fontSize: 11.5, color: '#6d141c', fontWeight: 700 }}>
                      {sc.knowledgeDetails.join(' • ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="cob-btn-burgundy" onClick={handleExitToSetup}>
                Play Again
              </button>
              <button type="button" className="cob-btn-parchment" onClick={onBackHome}>
                Back to Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROUND-START WHITE DIE ROLL & FLYING GOODS TO DEPOT ANIMATION */}
      {roundAnim && (
        <>
          <div className="cob-round-stage">
            <div
              className="cob-parchment-panel"
              style={{
                padding: '10px 18px',
                borderColor: '#8c1b27',
                borderWidth: 2.5,
                boxShadow: '0 14px 34px rgba(24, 10, 4, 0.55)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <DieFaceSvg
                value={roundAnim.whiteDie}
                color="#fbf3dc"
                size={54}
                rollKey={roundAnim.key}
                durationMs={800}
              />
              <div>
                <div
                  className="font-display"
                  style={{ fontSize: 15, fontWeight: 900, color: '#5c1018', lineHeight: 1.2 }}
                >
                  Phase {roundAnim.phaseLetter} • Round {roundAnim.roundInPhase}/5
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#3b2412', marginTop: 2 }}>
                  {roundAnim.stage === 'rolling'
                    ? 'Rolling White Die & Player Dice...'
                    : roundAnim.good
                    ? `Rolled [${roundAnim.whiteDie}] → Moving ${GOODS_META[roundAnim.good.colorIndex].name} to Depot ${roundAnim.whiteDie}!`
                    : `White Die rolled [${roundAnim.whiteDie}]!`}
                </div>
              </div>
              {roundAnim.good && (
                <div
                  ref={flightOriginRef}
                  style={{
                    width: 44,
                    height: 44,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: roundAnim.stage === 'rolling' ? 1 : 0,
                    transition: 'opacity 100ms ease',
                  }}
                >
                  <GoodsCrateBadge colorIndex={roundAnim.good.colorIndex} size={42} />
                </div>
              )}
            </div>
          </div>

          {roundAnim.stage === 'flying' && roundAnim.good && roundAnim.flight && (
            <div
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                zIndex: 140,
                pointerEvents: 'none',
                transform: roundAnim.flight.started
                  ? `translate3d(${roundAnim.flight.endX - 21}px, ${roundAnim.flight.endY - 21}px, 0) scale(0.62) rotate(360deg)`
                  : `translate3d(${roundAnim.flight.startX - 21}px, ${roundAnim.flight.startY - 21}px, 0) scale(1.18) rotate(0deg)`,
                transition: 'transform 640ms cubic-bezier(0.22, 0.85, 0.36, 1)',
                filter: 'drop-shadow(0 10px 18px rgba(24, 12, 4, 0.65)) drop-shadow(0 0 12px rgba(250, 204, 21, 0.85))',
              }}
            >
              <GoodsCrateBadge colorIndex={roundAnim.good.colorIndex} size={42} />
            </div>
          )}
        </>
      )}

      {clashEvent && cutscenesEnabled && !gameState.gameOver && (
        <CombatCutsceneModal
          kicker={`CASTLES OF BURGUNDY · ${clashEvent.badge}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor="#d97706"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'DUCHY OF BURGUNDY',
            name: clashEvent.playerName,
            accentColor: '#f59e0b',
            imageUrl: COB_CUTOUT_ASSETS.tokens.hexBackStandard,
            imageFit: 'contain',
            badgeText: `${clashEvent.vpAfter} VP Total`,
          }}
          rightSide={{
            roleLabel: clashEvent.badge,
            name: `+${clashEvent.vpDelta} Victory Points`,
            accentColor: '#22c55e',
            imageUrl: clashEvent.imgUrl,
            imageFit: 'contain',
            stamp: { text: `+${clashEvent.vpDelta} VP`, tone: 'gold' },
          }}
          centerBadge={{
            primary: `+${clashEvent.vpDelta} VP`,
            secondary: `Phase ${getPhaseLetter(gameState)}`,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Castles of Burgundy — Keyboard Hotkeys"
          subtitle={
            isTv
              ? 'Players make their moves on their phones.'
              : 'Select action dice, finish turns, open the Icon Guide, and toggle Cutscenes.'
          }
          accentColor="#d97706"
          shortcuts={isTv ? COB_TV_HOTKEYS : COB_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* ICON GUIDE & ENLARGED RESOURCE/TILE INSPECTOR MODALS */}
      <IconHelpModal
        open={showHelp}
        playerCount={gameState.players.length}
        onClose={() => setShowHelp(false)}
      />
      <ResourceInspectorModal
        target={inspectorTarget}
        playerCount={gameState.players.length}
        onClose={closeInspector}
        action={
          touchAction?.run
            ? {
                label: touchAction.cta,
                onConfirm: () => {
                  const run = touchAction.run;
                  closeInspector();
                  run();
                },
              }
            : null
        }
        note={touchAction?.blocked ?? null}
      />
    </>
  );
};
