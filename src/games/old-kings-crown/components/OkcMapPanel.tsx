import React from 'react';
import { MapPin } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { ALL_KINGDOM_CARDS, FACTIONS, LOCATIONS, REGION_IDS, REGIONS } from '../data';
import {
  computeClashStrength,
  getCardCommands,
  getCardLore,
  getEffectiveCardDef,
} from '../engine';
import { OKC_CUTOUT_ASSETS } from '../okcCutoutAssets';
import type {
  CouncilId,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from '../types';
import type { InspectTarget } from '../viewHelpers';
import { FactionCardArt } from './OkcCardArt';

export interface OkcMapPanelProps {
  gameState: OkcState;
  me: OkcPlayerState;
  isMyTurn: boolean;
  isTouch: boolean;
  setupAnim: SetupChoreographyResult;
  curClashRegion: RegionId | null;
  regionTappable: boolean;
  clashOrderDraft: RegionId[];
  setClashOrderDraft: React.Dispatch<React.SetStateAction<RegionId[]>>;
  regionDraft: Partial<Record<RegionId, string>>;
  setRegionDraft: React.Dispatch<React.SetStateAction<Partial<Record<RegionId, string>>>>;
  selectedHandCardUid: string | null;
  flankDestRegion: RegionId;
  governCouncil: CouncilId;
  setInspectTarget: (t: InspectTarget | null) => void;
  dispatchAction: (action: OkcAction) => void;
}

export const OkcMapPanel: React.FC<OkcMapPanelProps> = ({
  gameState,
  me,
  isMyTurn,
  isTouch,
  setupAnim,
  curClashRegion,
  regionTappable,
  clashOrderDraft,
  setClashOrderDraft,
  regionDraft,
  setRegionDraft,
  selectedHandCardUid,
  flankDestRegion,
  governCouncil,
  setInspectTarget,
  dispatchAction,
}) => {
  return (
    <div className={`okc-map-board ${setupAnim.waveClass('board', 'slide')}`}>
      {REGIONS.map((reg, regIdx) => {
        const clashIdx = gameState.clashOrder
          ? gameState.clashOrder.indexOf(reg.id)
          : clashOrderDraft.indexOf(reg.id);
        const roman =
          clashIdx === 0
            ? 'I'
            : clashIdx === 1
              ? 'II'
              : clashIdx === 2
                ? 'III'
                : null;
        const isCurrentClash = curClashRegion === reg.id;
        const draftAssignedUid = regionDraft[reg.id];
        const draftCard = draftAssignedUid
          ? me.hand.find((c) => c.uid === draftAssignedUid)
          : null;

        return (
          <div
            key={reg.id}
            className={`okc-region-box ${isCurrentClash ? 'active-clash' : ''} ${regionTappable && !clashOrderDraft.includes(reg.id) ? 'okc-tappable' : ''} ${setupAnim.waveClass('board', 'drop')}`}
            style={setupAnim.itemStyle('board', regIdx, 95)}
            onClick={() => {
              if (
                gameState.phase === 'summer_clash_order' &&
                isMyTurn &&
                !clashOrderDraft.includes(reg.id)
              ) {
                setClashOrderDraft((prev) => [...prev, reg.id]);
              } else if (
                gameState.phase === 'spring_region_cards' &&
                isMyTurn &&
                selectedHandCardUid
              ) {
                setRegionDraft((prev) => {
                  const next = { ...prev };
                  for (const k of REGION_IDS) {
                    if (next[k] === selectedHandCardUid) delete next[k];
                  }
                  next[reg.id] = selectedHandCardUid;
                  return next;
                });
              }
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {roman && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: '#f59e0b',
                      color: '#111',
                      fontWeight: 900,
                      fontSize: '0.78rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <img src={OKC_CUTOUT_ASSETS.tokens.clashMarker} alt="Clash" className="okc-token-icon" />
                    CLASH {roman}
                  </span>
                )}
                <strong style={{ fontSize: '0.95rem', color: '#fde69e' }}>
                  {reg.name}
                </strong>
                <span className="okc-region-sub" style={{ fontSize: '0.74rem', color: '#b4c0d4' }}>
                  {reg.subtitle}
                </span>
                {gameState.martialLawRegions.includes(reg.id) && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      padding: '2px 6px',
                      borderRadius: 4,
                      background: '#1d4ed8',
                    }}
                  >
                    🛡️ Martial Law
                  </span>
                )}
              </div>

              {/* Supporter Badges & Deploy Button */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {gameState.players.map((p) => {
                  const sup = gameState.regionSupporters[reg.id][p.id] ?? 0;
                  if (sup === 0) return null;
                  return (
                    <span
                      key={p.id}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: FACTIONS[p.faction].color,
                        fontSize: '0.73rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                      title={`${p.name} Supporters in ${reg.name}`}
                    >
                      <img src={OKC_CUTOUT_ASSETS.tokens.supporter} alt="Supporter" className="okc-token-icon" />
                      {sup}
                    </span>
                  );
                })}
                {gameState.phase === 'spring_actions' &&
                  isMyTurn &&
                  me.supportersReady > 0 && (
                    <button
                      className="okc-btn"
                      style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatchAction({
                          type: 'PLACE_SUPPORTERS',
                          playerId: me.id,
                          region: reg.id,
                          count: 1,
                        });
                      }}
                    >
                      +1 Supporter ({me.supportersReady} left)
                    </button>
                  )}
              </div>
            </div>

            {/* Region Kingdom Attachments */}
            {gameState.regionAttachments[reg.id].length > 0 && (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  marginTop: 6,
                  flexWrap: 'wrap',
                }}
              >
                {gameState.regionAttachments[reg.id].map((att, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: '0.72rem',
                      padding: '2px 8px',
                      borderRadius: 5,
                      background: 'rgba(234,179,8,0.2)',
                      border: '1px solid rgba(234,179,8,0.45)',
                      cursor: 'pointer',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInspectTarget({ kind: 'kingdom', defId: att.defId });
                    }}
                  >
                    📜 {ALL_KINGDOM_CARDS[att.defId]?.title}
                  </span>
                ))}
              </div>
            )}

            {/* Draft Preview during Spring Region Placement */}
            {draftCard && gameState.phase === 'spring_region_cards' && (
              <div
                style={{
                  marginTop: 6,
                  padding: '4px 8px',
                  borderRadius: 6,
                  background: 'rgba(250,204,21,0.18)',
                  border: '1px dashed #facc15',
                  fontSize: '0.76rem',
                }}
              >
                Assigned Secretly:{' '}
                <strong>{getEffectiveCardDef(draftCard).title}</strong> (Str{' '}
                {getEffectiveCardDef(draftCard).strength})
              </div>
            )}

            {/* Deployed Faction Cards in Region */}
            {gameState.regionCards[reg.id].length > 0 && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                  marginTop: 8,
                  padding: 6,
                  borderRadius: 8,
                  background: 'rgba(8, 12, 22, 0.68)',
                }}
              >
                {gameState.regionCards[reg.id].map((rc) => {
                  const owner = gameState.players.find(
                    (p) => p.id === rc.ownerId,
                  )!;
                  const canPeek = rc.revealed || rc.ownerId === me.id;
                  const cDef = getEffectiveCardDef(rc.card);
                  const usedCmds = rc.card.usedCommandsThisRound ?? [];
                  const cmds = rc.revealed
                    ? getCardCommands(gameState, owner, rc.card, reg.id).filter(
                        (c) => !usedCmds.includes(c),
                      )
                    : [];

                  return (
                    <div
                      key={rc.card.uid}
                      className={`okc-region-card ${rc.ownerId === me.id ? 'is-mine' : ''}`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        padding: 4,
                        borderRadius: 8,
                        border: `1px solid ${FACTIONS[owner.faction].color}`,
                        background: 'rgba(17,24,39,0.9)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          color: FACTIONS[owner.faction].accent,
                        }}
                      >
                        {owner.name}
                        {rc.card.deployInfluence > 0 &&
                          ` • 👑${rc.card.deployInfluence}`}
                      </div>
                      <FactionCardArt
                        faction={rc.card.originalFaction}
                        sheetIndex={cDef.sheetIndex}
                        width={74}
                        faceDown={!canPeek}
                        onClick={(e) => {
                          if (canPeek) {
                            // A finger tap on the card only enlarges it; it must not also pick the Region
                            if (isTouch) e.stopPropagation();
                            setInspectTarget({
                              kind: 'faction',
                              defId: rc.card.defId,
                            });
                          }
                        }}
                      />
                      <div style={{ fontSize: '0.7rem', fontWeight: 700 }}>
                        {canPeek
                          ? `${cDef.title} (${cDef.strength})`
                          : 'Face-Down'}
                      </div>

                      {/* Day & Autumn Command Buttons on Own Active Cards */}
                      {rc.ownerId === me.id &&
                        rc.revealed &&
                        isMyTurn &&
                        gameState.phase === 'summer_clash_day' &&
                        isCurrentClash && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              width: '100%',
                            }}
                          >
                            {cmds.includes('ambush') && me.hand.length > 0 && (
                              <button
                                className="okc-btn okc-btn-gold"
                                style={{
                                  padding: '2px 5px',
                                  fontSize: '0.68rem',
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatchAction({
                                    type: 'USE_COMMAND',
                                    playerId: me.id,
                                    cardUid: rc.card.uid,
                                    command: 'ambush',
                                    targetCardUid:
                                      selectedHandCardUid ?? me.hand[0].uid,
                                  });
                                }}
                              >
                                Ambush
                              </button>
                            )}
                            {cmds.includes('retreat') && (
                              <button
                                className="okc-btn"
                                style={{
                                  padding: '2px 5px',
                                  fontSize: '0.68rem',
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatchAction({
                                    type: 'USE_COMMAND',
                                    playerId: me.id,
                                    cardUid: rc.card.uid,
                                    command: 'retreat',
                                  });
                                }}
                              >
                                Retreat
                              </button>
                            )}
                            {cmds.includes('flank') &&
                              gameState.currentClashIndex < 2 && (
                                <button
                                  className="okc-btn"
                                  style={{
                                    padding: '2px 5px',
                                    fontSize: '0.68rem',
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextReg =
                                      gameState.clashOrder![
                                        gameState.currentClashIndex + 1
                                      ];
                                    dispatchAction({
                                      type: 'USE_COMMAND',
                                      playerId: me.id,
                                      cardUid: rc.card.uid,
                                      command: 'flank',
                                      targetRegion:
                                        gameState.clashOrder!.indexOf(
                                          flankDestRegion,
                                        ) > gameState.currentClashIndex
                                          ? flankDestRegion
                                          : nextReg,
                                      moveSupportersCount: 2,
                                    });
                                  }}
                                >
                                  Flank →
                                </button>
                              )}
                          </div>
                        )}

                      {rc.ownerId === me.id &&
                        isMyTurn &&
                        gameState.phase === 'autumn_actions' && (
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              width: '100%',
                            }}
                          >
                            {cmds.includes('rally_self') && (
                              <button
                                className="okc-btn"
                                style={{
                                  padding: '2px 5px',
                                  fontSize: '0.68rem',
                                }}
                                onClick={() =>
                                  dispatchAction({
                                    type: 'USE_COMMAND',
                                    playerId: me.id,
                                    cardUid: rc.card.uid,
                                    command: 'rally_self',
                                  })
                                }
                              >
                                Rally (Self)
                              </button>
                            )}
                            {cmds.includes('rally_two') && (
                              <button
                                className="okc-btn"
                                style={{
                                  padding: '2px 5px',
                                  fontSize: '0.68rem',
                                }}
                                onClick={() => {
                                  const other = REGION_IDS.flatMap(
                                    (r) => gameState.regionCards[r],
                                  ).find(
                                    (x) =>
                                      x.ownerId === me.id &&
                                      x.card.uid !== rc.card.uid,
                                  );
                                  dispatchAction({
                                    type: 'USE_COMMAND',
                                    playerId: me.id,
                                    cardUid: rc.card.uid,
                                    command: 'rally_two',
                                    targetCardUid: other?.card.uid,
                                  });
                                }}
                              >
                                Rally (Two)
                              </button>
                            )}
                            {cmds.includes('deploy_1') &&
                              rc.card.deployInfluence === 0 && (
                                <button
                                  className="okc-btn okc-btn-gold"
                                  style={{
                                    padding: '2px 5px',
                                    fontSize: '0.68rem',
                                  }}
                                  onClick={() =>
                                    dispatchAction({
                                      type: 'USE_COMMAND',
                                      playerId: me.id,
                                      cardUid: rc.card.uid,
                                      command: 'deploy_1',
                                    })
                                  }
                                >
                                  Deploy (1)
                                </button>
                              )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Live Clash Strength Tally */}
            {isCurrentClash && (
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  marginTop: 6,
                  fontSize: '0.76rem',
                  flexWrap: 'wrap',
                }}
              >
                <strong style={{ color: '#fde047' }}>Clash Strength:</strong>
                {gameState.players.map((p) => (
                  <span key={p.id}>
                    {p.name}:{' '}
                    <b>{computeClashStrength(gameState, reg.id, p.id)}</b>
                  </span>
                ))}
              </div>
            )}

            {/* The 2 Locations in this Region */}
            <div className="okc-locations-row">
              {reg.locations.map((locId) => {
                const loc = LOCATIONS[locId];
                const heraldsHere = gameState.players.filter(
                  (p) => p.heraldLocation === locId,
                );
                const canPlaceHerald =
                  gameState.phase === 'spring_heralds' && isMyTurn;
                const canClaimReward =
                  gameState.phase === 'summer_claim_reward' &&
                  isMyTurn &&
                  isCurrentClash;

                return (
                  <div
                    key={locId}
                    className={`okc-location-card ${canPlaceHerald || canClaimReward ? 'selectable' : ''}`}
                    onClick={(e) => {
                      // Locations fill most of a Region on a phone: let the tap through when the Region is the target
                      if (isTouch && regionTappable) return;
                      e.stopPropagation();
                      if (canPlaceHerald) {
                        dispatchAction({
                          type: 'PLACE_HERALD',
                          playerId: me.id,
                          location: locId,
                        });
                      } else if (canClaimReward) {
                        const relicCount = gameState.councils.relics.filter(
                          (en) => en.ownerId === me.id,
                        ).length;
                        const selCard = me.hand.find(
                          (c) => c.uid === selectedHandCardUid,
                        );
                        dispatchAction({
                          type: 'CLAIM_CLASH_REWARD',
                          playerId: me.id,
                          location: locId,
                          spendRelicVotes: relicCount,
                          castleCardUid:
                            locId === 'castle' && selCard ? selCard.uid : undefined,
                          castleCouncil:
                            locId === 'castle' ? governCouncil : undefined,
                          wildernessCardUid:
                            locId === 'wilderness' && selCard
                              ? selCard.uid
                              : me.hand.find(
                                  (c) => getCardLore(gameState, me, c) > 0,
                                )?.uid,
                          claimFavour: true,
                        });
                      }
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ fontSize: '0.82rem', color: '#f8e3ab' }}>
                        <MapPin
                          size={12}
                          style={{ verticalAlign: -2, marginRight: 3 }}
                        />
                        {loc.name}
                      </strong>
                      {locId === 'harvest_field' &&
                        !gameState.favourHolderId && (
                          <span
                            style={{
                              fontSize: '0.68rem',
                              color: '#fde047',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <img src={OKC_CUTOUT_ASSETS.tokens.kingdomsFavour} alt="Favour" className="okc-token-icon" />
                            Favour Here
                          </span>
                        )}
                    </div>
                    <div
                      style={{
                        fontSize: '0.71rem',
                        color: '#cbd5e1',
                        lineHeight: 1.3,
                      }}
                    >
                      {loc.rewardText}
                    </div>

                    {heraldsHere.length > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          gap: 4,
                          flexWrap: 'wrap',
                          marginTop: 3,
                        }}
                      >
                        {heraldsHere.map((hp) => (
                          <span
                            key={hp.id}
                            style={{
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: FACTIONS[hp.faction].color,
                              fontSize: '0.69rem',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <img src={OKC_CUTOUT_ASSETS.tokens.herald} alt="Herald" className="okc-token-icon" />
                            {hp.name} Herald
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
