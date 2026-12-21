import React from 'react';
import { Compass, Gavel, ScrollText, Swords } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { ALL_KINGDOM_CARDS, COUNCIL_INFO, FACTIONS, LOCATIONS, REGIONS } from '../data';
import {
  canStealKingdomSlot,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  getOccupyingStrength,
} from '../engine';
import type {
  CouncilId,
  LocationId,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from '../types';
import type { InspectTarget } from '../viewHelpers';
import { KingdomCardArt } from './OkcCardArt';

export interface OkcRoadAndCouncilsProps {
  gameState: OkcState;
  me: OkcPlayerState;
  isMyTurn: boolean;
  isPhone: boolean;
  isTouch: boolean;
  setupAnim: SetupChoreographyResult;
  roadTargetRegion: RegionId;
  setRoadTargetRegion: (r: RegionId) => void;
  roadTargetLocation: LocationId;
  setRoadTargetLocation: (l: LocationId) => void;
  selectedHandCardUid: string | null;
  setInspectTarget: (t: InspectTarget | null) => void;
  dispatchAction: (action: OkcAction) => void;
}

export const OkcRoadAndCouncils: React.FC<OkcRoadAndCouncilsProps> = ({
  gameState,
  me,
  isMyTurn,
  isPhone,
  isTouch,
  setupAnim,
  roadTargetRegion,
  setRoadTargetRegion,
  roadTargetLocation,
  setRoadTargetLocation,
  selectedHandCardUid,
  setInspectTarget,
  dispatchAction,
}) => {
  return (
    <div className="okc-col-left" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Great Road */}
      <div className={`okc-panel okc-zone-road ${setupAnim.waveClass('sites', 'slide')}`}>
        <div className="okc-panel-header">
          <span className="okc-panel-title">
            <Compass size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
            The Great Road ({gameState.kingdomDeck.length} in Deck)
          </span>
          {gameState.phase === 'spring_resolve_bids' && isMyTurn && (
            <div className="okc-road-targets" style={{ display: 'flex', gap: 4, fontSize: '0.72rem' }}>
              {isPhone && <span>Attach Region / Location cards to:</span>}
              <select
                value={roadTargetRegion}
                onChange={(e) =>
                  setRoadTargetRegion(e.target.value as RegionId)
                }
                style={{
                  background: '#0d1525',
                  color: '#fde68a',
                  border: '1px solid rgba(240,196,90,0.35)',
                  borderRadius: 5,
                  padding: '2px 5px',
                }}
                title="Target Region if acquiring a Region Kingdom Card"
              >
                {REGIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                value={roadTargetLocation}
                onChange={(e) =>
                  setRoadTargetLocation(e.target.value as LocationId)
                }
                style={{
                  background: '#0d1525',
                  color: '#fde68a',
                  border: '1px solid rgba(240,196,90,0.35)',
                  borderRadius: 5,
                  padding: '2px 5px',
                }}
                title="Target Location if acquiring a Location Kingdom Card"
              >
                {Object.values(LOCATIONS).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Revealed Spring Bids strip */}
        {gameState.phase === 'spring_resolve_bids' && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              marginBottom: 10,
              padding: 8,
              borderRadius: 8,
              background: 'rgba(240,196,90,0.09)',
            }}
          >
            {gameState.bidQueue.map((item, idx) => {
              const bp = gameState.players.find(
                (x) => x.id === item.playerId,
              )!;
              const bDef = bp.bidCard
                ? getEffectiveCardDef(bp.bidCard)
                : null;
              return (
                <div
                  key={bp.id}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    background:
                      idx === 0
                        ? 'rgba(250,204,21,0.22)'
                        : 'rgba(15,23,40,0.8)',
                    border: `1px solid ${FACTIONS[bp.faction].color}`,
                    fontSize: '0.76rem',
                  }}
                >
                  <strong>{bp.name}:</strong>{' '}
                  {bDef ? `${bDef.title} (Str ${item.effectiveStrength})` : '—'}
                </div>
              );
            })}
          </div>
        )}

        <div className="okc-road-grid">
          {(
            [
              { slot: 'deck_top' as const, id: gameState.kingdomDeck[0] ?? null, label: 'Deck Top' },
              { slot: 0 as const, id: gameState.greatRoad[0], label: 'Road I' },
              { slot: 1 as const, id: gameState.greatRoad[1], label: 'Road II' },
              { slot: 2 as const, id: gameState.greatRoad[2], label: 'Road III' },
            ] as const
          ).map(({ slot, id, label }, roadIdx) => {
            if (!id) {
              return (
                <div
                  key={String(slot)}
                  className={`okc-road-card ${setupAnim.waveClass('sites', 'deal')}`}
                  style={setupAnim.itemStyle('sites', roadIdx, 75)}
                >
                  <span style={{ fontSize: '0.72rem', opacity: 0.55 }}>
                    {label} — Empty
                  </span>
                </div>
              );
            }
            const kDef = ALL_KINGDOM_CARDS[id];
            const canTake =
              gameState.phase === 'spring_resolve_bids' && isMyTurn;
            return (
              <div
                key={String(slot)}
                className={`okc-road-card ${setupAnim.waveClass('sites', 'deal')}`}
                style={setupAnim.itemStyle('sites', roadIdx, 75)}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.7rem',
                    color: '#d4c39b',
                  }}
                >
                  <span>{label}</span>
                  <span style={{ textTransform: 'uppercase' }}>
                    {kDef.suit}
                  </span>
                </div>
                <KingdomCardArt
                  defId={id}
                  width={150}
                  onClick={() =>
                    setInspectTarget({ kind: 'kingdom', defId: id })
                  }
                />
                <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                  {kDef.title}
                </div>
                <div
                  style={{
                    fontSize: '0.7rem',
                    color: '#cbd5e1',
                    lineHeight: 1.3,
                  }}
                >
                  {kDef.rulesText}
                </div>
                {canTake && (
                  <button
                    className="okc-btn okc-btn-gold"
                    style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                    onClick={() =>
                      dispatchAction({
                        type: 'RESOLVE_BID',
                        playerId: me.id,
                        choice: 'take_road',
                        roadSlot: slot,
                        targetRegion: roadTargetRegion,
                        targetLocation: roadTargetLocation,
                      })
                    }
                  >
                    Acquire {kDef.title}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Stealable Rival Kingdom Slots during Resolve Bids */}
        {gameState.phase === 'spring_resolve_bids' &&
          isMyTurn &&
          me.bidCard && (
            <div style={{ marginTop: 8 }}>
              {gameState.players
                .filter((p) => p.id !== me.id)
                .flatMap((opp) =>
                  opp.occupiedKingdom.map((slot, sIdx) => {
                    const legal = canStealKingdomSlot(
                      gameState,
                      me,
                      me.bidCard!,
                      opp,
                      sIdx,
                    );
                    if (!legal) return null;
                    return (
                      <button
                        key={`${opp.id}_${sIdx}`}
                        className="okc-btn"
                        style={{
                          width: '100%',
                          marginTop: 5,
                          borderColor: '#f87171',
                        }}
                        onClick={() =>
                          dispatchAction({
                            type: 'RESOLVE_BID',
                            playerId: me.id,
                            choice: 'steal',
                            stealTargetPlayerId: opp.id,
                            stealSlotIndex: sIdx,
                          })
                        }
                      >
                        <Swords size={14} /> Steal{' '}
                        {ALL_KINGDOM_CARDS[slot.kingdomDefId].title} from{' '}
                        {opp.name} (Occ Str {getOccupyingStrength(opp, sIdx)})
                      </button>
                    );
                  }),
                )}
            </div>
          )}
      </div>

      {/* Three Councils */}
      <div
        className={`okc-panel okc-zone-councils ${setupAnim.waveClass('sites', 'slide')}`}
        style={setupAnim.itemStyle('sites', 1, 90)}
      >
        <div className="okc-panel-header">
          <span className="okc-panel-title">
            <Gavel size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
            The Three Councils
          </span>
          {gameState.phase === 'autumn_actions' &&
            isMyTurn &&
            !me.governedThisRound &&
            selectedHandCardUid && (
              <span style={{ fontSize: '0.72rem', color: '#fde047' }}>
                {isTouch ? 'Tap' : 'Click'} Govern on a Council!
              </span>
            )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {(['relics', 'secrets', 'oaths'] as CouncilId[]).map((cid) => {
            const info = COUNCIL_INFO[cid];
            const myVotes = getCouncilVotes(gameState, cid, me.id);
            const selectedCard = me.hand.find(
              (c) => c.uid === selectedHandCardUid,
            );
            const canGovernHere =
              gameState.phase === 'autumn_actions' &&
              isMyTurn &&
              !me.governedThisRound &&
              selectedCard &&
              getCardVotes(gameState, me, selectedCard) > 0;

            return (
              <div
                key={cid}
                style={{
                  padding: 8,
                  borderRadius: 8,
                  background: 'rgba(10, 16, 28, 0.78)',
                  border: '1px solid rgba(232,194,108,0.22)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ fontSize: '0.82rem', color: '#f8dc94' }}>
                    {info.name}
                  </strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {gameState.players.map((p) => {
                      const v = getCouncilVotes(gameState, cid, p.id);
                      if (v === 0) return null;
                      return (
                        <span
                          key={p.id}
                          style={{
                            padding: '1px 6px',
                            borderRadius: 999,
                            background: FACTIONS[p.faction].color,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                          }}
                        >
                          {FACTIONS[p.faction].shortName}: {v}v
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: '#b8c4d6',
                    marginTop: 3,
                  }}
                >
                  {info.text}
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 6,
                    marginTop: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  {canGovernHere && (
                    <button
                      className="okc-btn okc-btn-gold"
                      style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                      onClick={() =>
                        dispatchAction({
                          type: 'AUTUMN_GOVERN',
                          playerId: me.id,
                          cardUid: selectedCard.uid,
                          council: cid,
                        })
                      }
                    >
                      Govern {getEffectiveCardDef(selectedCard).title} Here
                    </button>
                  )}
                  {cid === 'secrets' &&
                    gameState.phase === 'autumn_actions' &&
                    isMyTurn &&
                    !me.usedCouncilSecrets &&
                    myVotes > 0 && (
                      <button
                        className="okc-btn"
                        style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                        onClick={() =>
                          dispatchAction({
                            type: 'USE_COUNCIL_SECRETS',
                            playerId: me.id,
                            locations: Array(myVotes).fill('harvest_field'),
                          })
                        }
                      >
                        Activate Secrets (+{myVotes} Markers)
                      </button>
                    )}
                  {cid === 'oaths' &&
                    gameState.phase === 'autumn_actions' &&
                    isMyTurn &&
                    !me.usedCouncilOaths &&
                    myVotes > 0 && (
                      <button
                        className="okc-btn"
                        style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                        onClick={() =>
                          dispatchAction({
                            type: 'USE_COUNCIL_OATHS',
                            playerId: me.id,
                          })
                        }
                      >
                        Activate Oaths (Recover Supporters)
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chronicle Log */}
      <div className="okc-panel okc-zone-log">
        <div className="okc-panel-header">
          <span className="okc-panel-title">
            <ScrollText size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
            Royal Chronicle
          </span>
        </div>
        <div
          style={{
            maxHeight: 165,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            fontSize: '0.75rem',
          }}
        >
          {[...gameState.log]
            .slice(-24)
            .reverse()
            .map((entry, i) => (
              <div
                key={`${entry.id}-${i}`}
                style={{
                  color: entry.faction
                    ? FACTIONS[entry.faction].accent
                    : '#d5deec',
                }}
              >
                <span style={{ opacity: 0.6 }}>
                  [Y{entry.round} {entry.season}]
                </span>{' '}
                {entry.text}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
