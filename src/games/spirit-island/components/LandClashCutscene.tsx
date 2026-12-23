import React from 'react';
import { Eye, Flame, Shield, Swords, X } from 'lucide-react';
import { getEffectiveDefend, canRavage, ravageAttack, landMatchesInvaderCard } from '../engine/coreOps';
import { AutoCloseSwitch, useAutoCloseCutscene } from '../../../hub/autoCloseCutscenes';
import type { GameState, LandState } from '../engine/types';
import { landName } from '../tableRules';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';

export interface LandClashItem {
  landId: string;
  terrain: LandState['terrain'];
  defend: number;
  blightAdded: number;
  dahanBefore: number;
  dahanAfter: number;
  dahanLost: number;
  invadersBefore: { city: number; town: number; explorer: number };
  invadersAfter: { city: number; town: number; explorer: number };
  invadersLost: { city: number; town: number; explorer: number };
  invaderDamageDealt: number;
  ravageDefended: boolean;
}

export interface SpiritLandClashEvent {
  id: number;
  kind: 'ravage' | 'power-strike' | 'blight';
  title: string;
  subtitle: string;
  fearEarned: number;
  lands: LandClashItem[];
}

function countInvaders(land: LandState) {
  let city = 0;
  let town = 0;
  let explorer = 0;
  for (const u of land.invaders) {
    if (u.type === 'city') city += 1;
    else if (u.type === 'town') town += 1;
    else explorer += 1;
  }
  return { city, town, explorer };
}

export function detectSpiritIslandDamageClash(
  before: GameState | null,
  after: GameState,
  seqId: number
): SpiritLandClashEvent | null {
  // Pieces that setup adds or takes away are not a strike.
  if (after.turn === 1 && after.phase === 'spirit_phase') return null;
  if (!before || before === after || before.turn > after.turn) return null;
  if (before.boards.join(',') !== after.boards.join(',')) return null;

  const isRavageStep =
    before.phase === 'invader_phase' &&
    before.invaderSubPhase === 'ravage' &&
    after.invaderSubPhase !== 'ravage';

  const oldUnitMap = new Map<string, { landId: string; damage: number }>();
  for (const l of Object.values(before.lands)) {
    for (const u of l.invaders) {
      oldUnitMap.set(u.id, { landId: l.id, damage: u.damage });
    }
  }
  const newUnitIds = new Set<string>();
  for (const l of Object.values(after.lands)) {
    for (const u of l.invaders) newUnitIds.add(u.id);
  }

  const items: LandClashItem[] = [];

  for (const afterLand of Object.values(after.lands)) {
    const oldLand = before.lands[afterLand.id];
    if (!oldLand) continue;

    const blightAdded = Math.max(0, afterLand.blight - oldLand.blight);
    const dahanLost = Math.max(0, oldLand.dahan - afterLand.dahan);
    // Ignore pure push/gather transfers for Dahan: check if total island Dahan actually fell!
    const totalDahanBefore = Object.values(before.lands).reduce((s, l) => s + l.dahan, 0);
    const totalDahanAfter = Object.values(after.lands).reduce((s, l) => s + l.dahan, 0);
    const realDahanLost = totalDahanAfter < totalDahanBefore ? dahanLost : 0;

    // Count invaders truly destroyed (removed from the island, not merely pushed to a neighbor)
    const destroyed = { city: 0, town: 0, explorer: 0 };
    for (const u of oldLand.invaders) {
      if (!newUnitIds.has(u.id)) {
        destroyed[u.type] += 1;
      }
    }
    const totalDestroyed = destroyed.city + destroyed.town + destroyed.explorer;

    let invaderDamageDealt = 0;
    for (const u of afterLand.invaders) {
      const prev = oldUnitMap.get(u.id);
      if (prev && prev.landId === afterLand.id && u.damage > prev.damage) {
        invaderDamageDealt += u.damage - prev.damage;
      }
    }

    const prevDefend = getEffectiveDefend(before, oldLand);
    const prevAttack = ravageAttack(before, oldLand);
    const ravageDefended = Boolean(
      isRavageStep &&
        canRavage(oldLand) &&
        landMatchesInvaderCard(oldLand, before.ravageCard) &&
        prevAttack > 0 &&
        prevDefend >= prevAttack &&
        blightAdded === 0 &&
        realDahanLost === 0
    );

    if (
      blightAdded > 0 ||
      realDahanLost > 0 ||
      totalDestroyed > 0 ||
      invaderDamageDealt > 0 ||
      ravageDefended
    ) {
      items.push({
        landId: afterLand.id,
        terrain: afterLand.terrain,
        defend: prevDefend,
        blightAdded,
        dahanBefore: oldLand.dahan,
        dahanAfter: afterLand.dahan,
        dahanLost: realDahanLost,
        invadersBefore: countInvaders(oldLand),
        invadersAfter: countInvaders(afterLand),
        invadersLost: destroyed,
        invaderDamageDealt,
        ravageDefended,
      });
    }
  }

  if (items.length === 0) return null;

  const fearBefore =
    before.earnedFearCards.length * before.fearPoolMax + (before.fearPoolMax - before.fearPool);
  const fearAfter =
    after.earnedFearCards.length * after.fearPoolMax + (after.fearPoolMax - after.fearPool);
  const fearEarned = Math.max(0, fearAfter - fearBefore);

  const anyBlight = items.some((x) => x.blightAdded > 0);
  const kind: SpiritLandClashEvent['kind'] = isRavageStep
    ? 'ravage'
    : anyBlight && items.every((x) => x.invadersLost.city + x.invadersLost.town + x.invadersLost.explorer === 0)
    ? 'blight'
    : 'power-strike';

  const landNames = items
    .map((x) => x.landId.endsWith('-0') ? landName(x.landId) : `${x.landId} (${x.terrain[0].toUpperCase()}${x.terrain.slice(1)})`)
    .slice(0, 3)
    .join(', ');
  const title =
    kind === 'ravage'
      ? `Invader Ravage in ${landNames}${items.length > 3 ? ` +${items.length - 3}` : ''}`
      : kind === 'blight'
      ? `Blight Spreads in ${landNames}`
      : `Spirit Power Strikes ${landNames}`;

  const latestLog =
    after.log[0]?.message ?? 'Damage & land effects resolved on the island.';

  return {
    id: seqId,
    kind,
    title,
    subtitle: latestLog,
    fearEarned,
    lands: items.slice(0, 4),
  };
}

export const LandClashCutsceneModal: React.FC<{
  event: SpiritLandClashEvent;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}> = ({ event, peekBoard, onTogglePeek, onDisableCutscenes, onClose }) => {
  useAutoCloseCutscene(peekBoard ? null : event.id, onClose);
  if (peekBoard) {
    return (
      <div className="si-clash-peek-bar" role="status" aria-live="polite">
        <span className="si-clash-peek-label">
          <Swords size={14} color="#fde047" />
          <strong>{event.title}</strong>
        </span>
        <button type="button" className="si-clash-btn is-primary" onClick={onTogglePeek}>
          <Eye size={13} /> Return to Cutscene <kbd className="si-kbd">P</kbd>
        </button>
        <button type="button" className="si-clash-btn" onClick={onClose}>
          Continue <kbd className="si-kbd">Enter</kbd>
        </button>
      </div>
    );
  }

  return (
    <div
      className="si-clash-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={event.title}
    >
      <div className={`si-clash-modal kind-${event.kind}`}>
        <div className="si-clash-head">
          <div>
            <div className="si-clash-kicker">
              {event.kind === 'ravage' ? (
                <>
                  <Flame size={12} /> INVADER RAVAGE &amp; DAHAN COUNTERATTACK
                </>
              ) : event.kind === 'blight' ? (
                <>
                  <Flame size={12} /> BLIGHT CASCADE
                </>
              ) : (
                <>
                  <Swords size={12} /> SPIRIT POWER DAMAGE
                </>
              )}
              {event.fearEarned > 0 && (
                <span className="si-clash-fear-pill">
                  <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.fear} alt="" />
                  +{event.fearEarned} Fear
                </span>
              )}
            </div>
            <h2 className="si-clash-title">{event.title}</h2>
            <p className="si-clash-sub">{event.subtitle}</p>
          </div>

          <div className="si-clash-head-actions">
            <button
              type="button"
              className="si-clash-close"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Affected Land Battle Cards */}
        <div className="si-clash-lands">
          {event.lands.map((land) => {
            const totalDestroyed =
              land.invadersLost.city + land.invadersLost.town + land.invadersLost.explorer;
            return (
              <div key={land.landId} className="si-clash-land-card">
                <div className="si-clash-land-head">
                  <strong>
                    {land.landId.endsWith('-0') ? landName(land.landId) : `Land ${land.landId} · ${land.terrain.toUpperCase()}`}
                  </strong>
                  <div className="si-clash-badges">
                    {land.defend > 0 && (
                      <span className="si-clash-badge is-defend">
                        <Shield size={11} /> Defend {land.defend}
                      </span>
                    )}
                    {land.ravageDefended && (
                      <span className="si-clash-badge is-safe">Ravage Defended!</span>
                    )}
                    {land.blightAdded > 0 && (
                      <span className="si-clash-badge is-blight">
                        <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight} alt="" />
                        +{land.blightAdded} Blight
                      </span>
                    )}
                  </div>
                </div>

                <div className="si-clash-versus">
                  {/* Left: Dahan Defenders */}
                  <div className="si-clash-col is-dahan">
                    <span className="si-clash-col-label">DAHAN</span>
                    <div className="si-clash-pieces">
                      {Array.from({ length: Math.min(6, land.dahanAfter) }).map((_, i) => (
                        <img
                          key={`da-${i}`}
                          src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.dahan}
                          alt="Dahan"
                          className="si-clash-sprite"
                        />
                      ))}
                      {Array.from({ length: Math.min(4, land.dahanLost) }).map((_, i) => (
                        <span key={`dl-${i}`} className="si-clash-fallen">
                          <img
                            src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.dahan}
                            alt="Fallen Dahan"
                            className="si-clash-sprite"
                          />
                          <i>✕</i>
                        </span>
                      ))}
                      {land.dahanBefore === 0 && (
                        <span className="si-clash-none">No Dahan</span>
                      )}
                    </div>
                    {land.dahanLost > 0 && (
                      <small className="si-clash-delta is-bad">−{land.dahanLost} Dahan</small>
                    )}
                  </div>

                  <div className="si-clash-mid">
                    <Swords size={18} color="#fde047" />
                    {totalDestroyed > 0 && (
                      <span className="si-clash-hit-tag">−{totalDestroyed} Inv</span>
                    )}
                    {land.invaderDamageDealt > 0 && (
                      <span className="si-clash-hit-tag">{land.invaderDamageDealt} Dmg</span>
                    )}
                  </div>

                  {/* Right: Invaders */}
                  <div className="si-clash-col is-invaders">
                    <span className="si-clash-col-label">INVADERS</span>
                    <div className="si-clash-pieces">
                      {(['city', 'town', 'explorer'] as const).map((type) => (
                        <React.Fragment key={type}>
                          {Array.from({ length: Math.min(4, land.invadersAfter[type]) }).map((_, i) => (
                            <img
                              key={`${type}-a-${i}`}
                              src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens[type]}
                              alt={type}
                              className="si-clash-sprite"
                            />
                          ))}
                          {Array.from({ length: Math.min(4, land.invadersLost[type]) }).map((_, i) => (
                            <span key={`${type}-l-${i}`} className="si-clash-fallen">
                              <img
                                src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens[type]}
                                alt={`Destroyed ${type}`}
                                className="si-clash-sprite"
                              />
                              <i>✕</i>
                            </span>
                          ))}
                        </React.Fragment>
                      ))}
                      {land.invadersBefore.city +
                        land.invadersBefore.town +
                        land.invadersBefore.explorer ===
                        0 && <span className="si-clash-none">Cleared</span>}
                    </div>
                    {totalDestroyed > 0 && (
                      <small className="si-clash-delta is-good">
                        Destroyed:{' '}
                        {[
                          land.invadersLost.city ? `${land.invadersLost.city} City` : '',
                          land.invadersLost.town ? `${land.invadersLost.town} Town` : '',
                          land.invadersLost.explorer ? `${land.invadersLost.explorer} Exp` : '',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </small>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="si-clash-foot">
          <button
            type="button"
            className="si-clash-link"
            onClick={() => {
              onDisableCutscenes();
              onClose();
            }}
          >
            Prefer faster play? Turn Land Cutscenes Off
          </button>
          <AutoCloseSwitch sceneKey={event.id} />
          <button type="button" className="si-clash-btn is-primary" onClick={onClose}>
            Continue <kbd className="si-kbd">Enter</kbd>
          </button>
        </div>
      </div>
      {/* Bottom-anchored, like every Peek Board in the Hub. */}
      <button
        type="button"
        className="si-clash-btn is-accent si-clash-peek-toggle"
        onClick={onTogglePeek}
        title="Temporarily hide popup to inspect the island (P)"
      >
        <Eye size={13} /> Peek Board <kbd className="si-kbd">P</kbd>
      </button>
    </div>
  );
};
