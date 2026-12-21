import React from 'react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { ALL_KINGDOM_CARDS, FACTION_CARDS, FACTIONS, HQ_CARDS, TACTICS } from '../data';
import { getOccupyingStrength, playerHasKingdom } from '../engine';
import { OKC_CUTOUT_ASSETS } from '../okcCutoutAssets';
import type { OkcAction, OkcPlayerState, OkcState } from '../types';
import type { InspectTarget } from '../viewHelpers';
import { FactionCardArt, HqCardArt, KingdomCardArt, TacticTileArt } from './OkcCardArt';

export interface OkcFactionMatProps {
  gameState: OkcState;
  me: OkcPlayerState;
  viewedPlayer: OkcPlayerState;
  setViewedPlayerId: (id: string) => void;
  isMyTurn: boolean;
  isPhone: boolean;
  setupAnim: SetupChoreographyResult;
  selectedHandCardUid: string | null;
  setInspectTarget: (t: InspectTarget | null) => void;
  dispatchAction: (action: OkcAction) => void;
}

export const OkcFactionMat: React.FC<OkcFactionMatProps> = ({
  gameState,
  me,
  viewedPlayer,
  setViewedPlayerId,
  isMyTurn,
  isPhone,
  setupAnim,
  selectedHandCardUid,
  setInspectTarget,
  dispatchAction,
}) => {
  return (
    <div className="okc-zone-realm" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="okc-panel">
        <div className={setupAnim.waveClass('factions', 'slide')}>
          <div className="okc-panel-header">
            <span className="okc-panel-title">
              {FACTIONS[viewedPlayer.faction].name} — {viewedPlayer.name}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              {gameState.players.map((p) => (
                <button
                  key={p.id}
                  className="okc-btn"
                  style={{
                    padding: '2px 7px',
                    fontSize: '0.7rem',
                    background:
                      viewedPlayer.id === p.id
                        ? FACTIONS[p.faction].color
                        : 'rgba(15,22,36,0.8)',
                  }}
                  onClick={() => setViewedPlayerId(p.id)}
                >
                  {FACTIONS[p.faction].shortName}
                </button>
              ))}
            </div>
          </div>

          <div
            className="okc-realm-banner"
            style={{
              borderRadius: 8,
              height: 76,
              background: `url('${FACTIONS[viewedPlayer.faction].playerBoard}') center/cover no-repeat`,
              border: `1px solid ${FACTIONS[viewedPlayer.faction].color}`,
              marginBottom: 6,
            }}
            aria-label={`${FACTIONS[viewedPlayer.faction].name} faction board`}
          />
          <div className="okc-board-banner-stats">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <img src={OKC_CUTOUT_ASSETS.tokens.supporter} alt="Supporters" className="okc-token-icon" />
              Ready: <b>{viewedPlayer.supportersReady}</b> • Lost:{' '}
              <b>{viewedPlayer.supportersLost}</b>
            </span>
            <span>
              {isPhone && (
                <>
                  Hand: <b>{viewedPlayer.hand.length}/{viewedPlayer.handSize}</b> •{' '}
                </>
              )}
              Deck: <b>{viewedPlayer.deck.length}</b> • Discard:{' '}
              <b>{viewedPlayer.discard.length}</b> • Lost:{' '}
              <b>{viewedPlayer.lost.length}</b>
            </span>
          </div>

          {/* Occupied Kingdom Cards & HQs */}
          <div
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              color: '#f5d487',
              marginBottom: 5,
            }}
          >
            OCCUPIED KINGDOM CARDS & HQS
          </div>
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 10,
            }}
          >
            {viewedPlayer.occupiedKingdom.length === 0 &&
              viewedPlayer.hqs.length === 0 &&
              viewedPlayer.supplyKingdom.length === 0 && (
                <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                  None acquired yet.
                </span>
              )}
            {viewedPlayer.occupiedKingdom.map((slot, idx) => {
              const kDef = ALL_KINGDOM_CARDS[slot.kingdomDefId];
              const occStr = getOccupyingStrength(viewedPlayer, idx);
              const canActivate =
                viewedPlayer.id === me.id &&
                isMyTurn &&
                !slot.usedThisRound &&
                ((kDef.season === 'spring' &&
                  gameState.phase === 'spring_actions') ||
                  (kDef.season === 'day' &&
                    gameState.phase === 'summer_clash_day') ||
                  (kDef.season === 'autumn' &&
                    gameState.phase === 'autumn_actions'));
              return (
                <div
                  key={`${slot.kingdomDefId}_${idx}`}
                  style={{
                    padding: 5,
                    borderRadius: 8,
                    background: 'rgba(10,15,26,0.85)',
                    border: '1px solid rgba(240,196,90,0.3)',
                    width: 142,
                  }}
                >
                  <KingdomCardArt
                    defId={slot.kingdomDefId}
                    width={130}
                    onClick={() =>
                      setInspectTarget({
                        kind: 'kingdom',
                        defId: slot.kingdomDefId,
                      })
                    }
                  />
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, marginTop: 3 }}>
                    {kDef.title}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#fbbf24' }}>
                    Occupied Str: {occStr}
                  </div>
                  {canActivate && (
                    <button
                      className="okc-btn okc-btn-gold"
                      style={{
                        width: '100%',
                        marginTop: 4,
                        padding: '3px 6px',
                        fontSize: '0.7rem',
                      }}
                      onClick={() =>
                        dispatchAction({
                          type: 'USE_KINGDOM_CARD',
                          playerId: me.id,
                          kingdomDefId: slot.kingdomDefId,
                          targetCardUid: selectedHandCardUid ?? undefined,
                        })
                      }
                    >
                      Activate
                    </button>
                  )}
                </div>
              );
            })}

            {viewedPlayer.hqs.map((hq) => {
              const hDef = HQ_CARDS[hq.defId];
              const canUseHq =
                viewedPlayer.id === me.id &&
                isMyTurn &&
                !hq.usedThisRound &&
                ((hDef.season === 'spring' &&
                  gameState.phase === 'spring_actions') ||
                  (hDef.season === 'day' &&
                    gameState.phase === 'summer_clash_day') ||
                  (hDef.season === 'autumn' &&
                    gameState.phase === 'autumn_actions'));
              return (
                <div
                  key={hq.defId}
                  style={{
                    padding: 5,
                    borderRadius: 8,
                    background: 'rgba(10,15,26,0.85)',
                    border: '1px solid rgba(240,196,90,0.45)',
                    width: 108,
                  }}
                >
                  <HqCardArt
                    sheetIndex={hDef.sheetIndex}
                    width={96}
                    onClick={() =>
                      setInspectTarget({ kind: 'hq', defId: hq.defId })
                    }
                  />
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: 3 }}>
                    HQ: {hDef.title}
                  </div>
                  {canUseHq && (
                    <button
                      className="okc-btn okc-btn-gold"
                      style={{
                        width: '100%',
                        marginTop: 4,
                        padding: '3px 6px',
                        fontSize: '0.68rem',
                      }}
                      onClick={() =>
                        dispatchAction({
                          type: 'USE_HQ',
                          playerId: me.id,
                          hqDefId: hq.defId,
                          option: 'both',
                        })
                      }
                    >
                      Use HQ
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* 4 Tactic Tiles */}
          <div
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              color: '#f5d487',
              marginBottom: 5,
            }}
          >
            TACTIC TILES
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 6,
              marginBottom: 12,
            }}
          >
            {viewedPlayer.tactics.map((tac) => {
              const tDef = TACTICS[tac.defId];
              const canUseTac =
                viewedPlayer.id === me.id &&
                isMyTurn &&
                !tac.exhausted &&
                !tac.burned &&
                tac.defId !== 'tac_royal_seal' &&
                ((tDef.season === 'spring' &&
                  gameState.phase === 'spring_actions') ||
                  (tDef.season === 'day' &&
                    gameState.phase === 'summer_clash_day') ||
                  (tDef.season === 'autumn' &&
                    gameState.phase === 'autumn_actions'));
              return (
                <div
                  key={tac.defId}
                  style={{
                    padding: 4,
                    borderRadius: 8,
                    background: 'rgba(10,15,25,0.75)',
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  <TacticTileArt
                    sheetIndex={tDef.sheetIndex}
                    width={132}
                    exhausted={tac.exhausted || tac.burned}
                    onClick={() =>
                      setInspectTarget({ kind: 'tactic', defId: tac.defId })
                    }
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: 3,
                      fontSize: '0.7rem',
                    }}
                  >
                    <span>
                      {tDef.title}
                      {tac.markers > 0 ? ` (${tac.markers})` : ''}
                    </span>
                    {canUseTac && (
                      <button
                        className="okc-btn"
                        style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                        onClick={() =>
                          dispatchAction({
                            type: 'USE_TACTIC',
                            playerId: me.id,
                            tacticDefId: tac.defId,
                          })
                        }
                      >
                        Use
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Site of Power Shop */}
        <div className={setupAnim.waveClass('sites', 'slide')}>
          <div
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              color: '#f5d487',
              marginBottom: 5,
            }}
          >
            SITE OF POWER (SPEND 🔑 LORE)
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {viewedPlayer.siteOfPowerCards.map((cid, sopIdx) => {
              const cDef = FACTION_CARDS[cid];
              const canBuy =
                isMyTurn &&
                (viewedPlayer.id === me.id ||
                  playerHasKingdom(me, 'wkg_binding_stone')) &&
                me.lore >= (cDef.loreCost ?? 99);
              return (
                <div
                  key={cid}
                  className={setupAnim.waveClass('sites', 'deal')}
                  style={{
                    padding: 4,
                    borderRadius: 8,
                    background: 'rgba(10,15,25,0.85)',
                    border: '1px solid rgba(240,196,90,0.28)',
                    width: 92,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    ...setupAnim.itemStyle('sites', sopIdx, 70),
                  }}
                >
                  <FactionCardArt
                    faction={cDef.faction}
                    sheetIndex={cDef.sheetIndex}
                    width={80}
                    onClick={() =>
                      setInspectTarget({ kind: 'faction', defId: cid })
                    }
                  />
                  <div
                    style={{
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      textAlign: 'center',
                    }}
                  >
                    {cDef.title}
                  </div>
                  <button
                    className={`okc-btn ${canBuy ? 'okc-btn-gold' : ''}`}
                    disabled={!canBuy}
                    style={{
                      padding: '2px 6px',
                      fontSize: '0.68rem',
                      width: '100%',
                    }}
                    onClick={() =>
                      dispatchAction({
                        type: 'BUY_SITE_OF_POWER',
                        playerId: me.id,
                        targetId: cid,
                      })
                    }
                  >
                    🔑 {cDef.loreCost} Lore
                  </button>
                </div>
              );
            })}

            {viewedPlayer.siteOfPowerHqs.map((hid, hqIdx) => {
              const hDef = HQ_CARDS[hid];
              const canBuy =
                viewedPlayer.id === me.id &&
                isMyTurn &&
                me.lore >= hDef.loreCost;
              return (
                <div
                  key={hid}
                  className={setupAnim.waveClass('sites', 'deal')}
                  style={{
                    padding: 4,
                    borderRadius: 8,
                    background: 'rgba(10,15,25,0.85)',
                    border: '1px solid rgba(240,196,90,0.38)',
                    width: 92,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    ...setupAnim.itemStyle(
                      'sites',
                      viewedPlayer.siteOfPowerCards.length + hqIdx,
                      70,
                    ),
                  }}
                >
                  <HqCardArt
                    sheetIndex={hDef.sheetIndex}
                    width={80}
                    onClick={() =>
                      setInspectTarget({ kind: 'hq', defId: hid })
                    }
                  />
                  <div
                    style={{
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      textAlign: 'center',
                    }}
                  >
                    HQ: {hDef.title}
                  </div>
                  <button
                    className={`okc-btn ${canBuy ? 'okc-btn-gold' : ''}`}
                    disabled={!canBuy}
                    style={{
                      padding: '2px 6px',
                      fontSize: '0.68rem',
                      width: '100%',
                    }}
                    onClick={() =>
                      dispatchAction({
                        type: 'BUY_SITE_OF_POWER',
                        playerId: me.id,
                        targetId: hid,
                      })
                    }
                  >
                    🔑 {hDef.loreCost} Lore
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
