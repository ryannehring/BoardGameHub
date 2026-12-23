import React, { useState } from 'react';
import {
  BookOpen,
  Castle,
  Crown,
  Eye,
  Keyboard,
  Lightbulb,
  MapPin,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { AutoCloseSwitch, useAutoCloseCutscene } from '../../hub/autoCloseCutscenes';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  AID_TIES_ART,
  AID_TOWERS_ART,
  BOARD_ART,
  CLAN_META,
  IRELAND_MISSION_BACK,
  SCOTLAND_MISSION_BACK,
  missionArt,
  tileArt,
  towerBonusArt,
} from './assets';
import { TOWER_BONUS_META } from './engine';
import { mapById } from './maps';
import { irelandMissionById, scotlandMissionById, tileLabel } from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import type { HexDef, MapId, RebirthState, TileKind, TowerBonusId } from './types';

export interface RebirthCutsceneEvent {
  id: number;
  kind: 'castle-seized' | 'castle-claimed' | 'settlement' | 'cathedral' | 'tower' | 'public-mission';
  title: string;
  subtitle: string;
  actorSeat: number;
  rivalSeat?: number;
  highlightHexIds: string[];
  vpDelta: number;
  towerBonus?: TowerBonusId;
  missionId?: string;
  missionIsPrivate?: boolean;
  details: string[];
}

export function detectRebirthSpotlight(
  prev: RebirthState,
  next: RebirthState,
  seqId: number
): RebirthCutsceneEvent | null {
  if (prev.lastPlacedHex === next.lastPlacedHex && prev.log.length === next.log.length) {
    return null;
  }

  const actorSeat = prev.activePlayer;
  const actor = next.players[actorSeat];
  if (!actor) return null;

  const map = mapById(next.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));
  const vpDelta = Math.max(0, actor.score - (prev.players[actorSeat]?.score ?? 0));
  const placedHex = next.lastPlacedHex;

  // 1. Castle Seized (highest drama — head-to-head majority clash!)
  for (const [castleId, newOwner] of Object.entries(next.castleOwners)) {
    const oldOwner = prev.castleOwners[castleId];
    if (oldOwner !== undefined && oldOwner !== newOwner) {
      const cHex = hexById.get(castleId);
      const rival = next.players[oldOwner];
      const details: string[] = [];
      for (const p of next.players) {
        let total = 0;
        let farms = 0;
        for (const n of map.neighbors[castleId] ?? []) {
          const pt = next.board[n];
          if (pt && pt.owner === p.id) {
            total += 1;
            if (pt.kind === 'energy' || pt.kind === 'food') farms += 1;
          }
        }
        if (total > 0) {
          details.push(
            `${p.name}: ${total} adjacent tile${total === 1 ? '' : 's'} (${farms} farm${farms === 1 ? '' : 's'})`
          );
        }
      }
      return {
        id: seqId,
        kind: 'castle-seized',
        title: `${actor.name} Seized ${cHex?.name ?? 'Castle'}!`,
        subtitle: `Wrested control (+5 VP) from ${rival?.name ?? 'rival clan'}`,
        actorSeat: newOwner,
        rivalSeat: oldOwner,
        highlightHexIds: placedHex ? [castleId, placedHex] : [castleId],
        vpDelta,
        details,
      };
    }
  }

  // 2. Medium / Large / Sprawling Settlement Completed
  const newSettId = next.scoredSettlements.find((sid) => !prev.scoredSettlements.includes(sid));
  if (newSettId) {
    const sett = map.settlements.find((s) => s.id === newSettId);
    if (sett && sett.size !== 'small') {
      const standingLines: string[] = [];
      for (const p of next.players) {
        const diff = p.score - (prev.players[p.id]?.score ?? 0);
        if (diff > 0) {
          standingLines.push(`${p.name} earned +${diff} VP`);
        }
      }
      const label = sett.size.charAt(0).toUpperCase() + sett.size.slice(1);
      return {
        id: seqId,
        kind: 'settlement',
        title: `${label} Settlement Completed!`,
        subtitle: `${actor.name} placed the final tile (${sett.hexIds.length} hexes)`,
        actorSeat,
        highlightHexIds: [...sett.hexIds],
        vpDelta,
        details: standingLines.length > 0 ? standingLines : [next.log[0] ?? 'Settlement scored!'],
      };
    }
  }

  // 3. Ireland Public Mission Claimed
  for (let i = 0; i < next.publicMissions.length; i++) {
    const pmPrev = prev.publicMissions[i];
    const pmNext = next.publicMissions[i];
    if (!pmPrev || !pmNext) continue;
    const claimedFirst = pmPrev.firstWinner === null && pmNext.firstWinner !== null;
    const claimedLater = pmNext.laterWinners.length > pmPrev.laterWinners.length;
    if (claimedFirst || claimedLater) {
      const def = irelandMissionById(pmNext.missionId);
      return {
        id: seqId,
        kind: 'public-mission',
        title: `Public Mission Completed: ${def.title}!`,
        subtitle: `${actor.name} ${claimedFirst ? 'claimed 1st place' : 'completed the mission'}`,
        actorSeat,
        highlightHexIds: placedHex ? [placedHex] : [],
        vpDelta,
        missionId: pmNext.missionId,
        missionIsPrivate: false,
        details: [def.description, next.log[0] ?? ''],
      };
    }
  }

  // 4. Castle Claimed (first time claimed!)
  for (const [castleId, newOwner] of Object.entries(next.castleOwners)) {
    if (prev.castleOwners[castleId] === undefined) {
      const cHex = hexById.get(castleId);
      return {
        id: seqId,
        kind: 'castle-claimed',
        title: `${actor.name} Claimed ${cHex?.name ?? 'Castle'}!`,
        subtitle: 'Controls this Castle (+5 VP at Final Scoring unless seized)',
        actorSeat: newOwner,
        highlightHexIds: placedHex ? [castleId, placedHex] : [castleId],
        vpDelta,
        details: [next.log[0] ?? `${actor.name} placed adjacent to ${cHex?.name}.`],
      };
    }
  }

  // 5. Scotland Cathedral Visited
  const newCath = actor.visitedCathedrals.find(
    (cid) => !(prev.players[actorSeat]?.visitedCathedrals.includes(cid))
  );
  if (newCath) {
    const cHex = hexById.get(newCath);
    const drawnMission =
      actor.privateMissions.length > (prev.players[actorSeat]?.privateMissions.length ?? 0)
        ? actor.privateMissions[actor.privateMissions.length - 1]
        : undefined;
    return {
      id: seqId,
      kind: 'cathedral',
      title: `${actor.name} Visited ${cHex?.name ?? 'Cathedral'}!`,
      subtitle: 'Drew a secret Cathedral Mission card',
      actorSeat,
      highlightHexIds: placedHex ? [newCath, placedHex] : [newCath],
      vpDelta,
      missionId: drawnMission,
      missionIsPrivate: true,
      details: [next.log[0] ?? 'Secret mission added to Clan hand.'],
    };
  }

  // 6. Ireland Round Tower Triggered
  const newTower = actor.visitedTowers.find(
    (tid) => !(prev.players[actorSeat]?.visitedTowers.includes(tid))
  );
  if (newTower) {
    const tHex = hexById.get(newTower);
    const bonus = next.towerBonuses[newTower];
    const meta = bonus ? TOWER_BONUS_META[bonus] : null;
    return {
      id: seqId,
      kind: 'tower',
      title: `${actor.name} Activated ${tHex?.name ?? 'Round Tower'}!`,
      subtitle: meta ? meta.name : 'Round Tower Bonus',
      actorSeat,
      highlightHexIds: placedHex ? [newTower, placedHex] : [newTower],
      vpDelta,
      towerBonus: bonus,
      details: [meta?.detail ?? 'Special Round Tower bonus triggered.', next.log[0] ?? ''],
    };
  }

  return null;
}

/* ==================== CUTSCENE POP-UP WITH PEEK BOARD ==================== */

export const RebirthCutsceneModal: React.FC<{
  event: RebirthCutsceneEvent;
  game: RebirthState;
  viewerSeat: number;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}> = ({
  event,
  game,
  viewerSeat,
  peekBoard,
  onTogglePeek,
  onDisableCutscenes,
  onClose,
}) => {
  const isPhone = useIsPhone();
  const actor = game.players[event.actorSeat]!;
  const sceneKey = `${event.kind}|${event.title}`;
  useAutoCloseCutscene(peekBoard ? null : sceneKey, onClose);
  const rival = event.rivalSeat !== undefined ? game.players[event.rivalSeat] : null;

  if (peekBoard) {
    return (
      <div className="rb-peek-bar" role="status" aria-live="polite">
        <span className="rb-peek-label">
          <Sparkles size={14} color="#f0be4a" />
          <strong>{event.title}</strong>
        </span>
        <button type="button" className="rb-btn rb-btn-sm is-on" onClick={onTogglePeek}>
          <Eye size={13} /> Return to Event <kbd className="rb-kbd">P</kbd>
        </button>
        <button type="button" className="rb-btn rb-btn-sm" onClick={onClose}>
          Continue <kbd className="rb-kbd">Enter</kbd>
        </button>
      </div>
    );
  }

  const canRevealPrivateMission =
    !event.missionIsPrivate || (!actor.ai && actor.id === viewerSeat);

  return (
    <div className="rb-modal-backdrop" role="dialog" aria-modal="true" aria-label={event.title}>
      <div className={`rb-cutscene-card kind-${event.kind}`}>
        <div className="rb-cutscene-head">
          <div>
            <span className="rb-kicker">
              {event.kind === 'castle-seized' && <><Swords size={12} /> CASTLE MAJORITY CLASH</>}
              {event.kind === 'castle-claimed' && <><Castle size={12} /> CASTLE CLAIMED</>}
              {event.kind === 'settlement' && <><Trophy size={12} /> SETTLEMENT SCORED</>}
              {event.kind === 'cathedral' && <><Sparkles size={12} /> CATHEDRAL PILGRIMAGE</>}
              {event.kind === 'tower' && <><Crown size={12} /> ROUND TOWER ACTIVATED</>}
              {event.kind === 'public-mission' && <><Trophy size={12} /> PUBLIC MISSION</>}
            </span>
            <h2 className="rb-cutscene-title">{event.title}</h2>
            <p className="rb-cutscene-sub">{event.subtitle}</p>
          </div>

          <div className="rb-cutscene-head-actions">
            <button
              type="button"
              className="rb-btn rb-btn-sm"
              onClick={onTogglePeek}
              title="Temporarily hide popup to inspect the board (P)"
            >
              <Eye size={13} /> Peek Board <kbd className="rb-kbd">P</kbd>
            </button>
            <button
              type="button"
              className="rb-modal-close"
              onClick={onClose}
              aria-label="Continue"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Visual Pieces / Cards Stage */}
        <div className="rb-cutscene-stage">
          {event.kind === 'castle-seized' && rival ? (
            <div className="rb-cutscene-clash">
              <div
                className="rb-clash-clan is-winner"
                style={{ '--cc': CLAN_META[actor.clan].color } as React.CSSProperties}
              >
                <img
                  src={REBIRTH_DELUXE_ASSETS.castles[actor.clan]}
                  alt={`${CLAN_META[actor.clan].name} Castle`}
                  className="rb-cutscene-piece"
                />
                <strong>{actor.name}</strong>
                <span>New Controller (+5 VP)</span>
              </div>
              <div className="rb-clash-vs">
                <Swords size={22} color="#f0be4a" />
              </div>
              <div
                className="rb-clash-clan is-ousted"
                style={{ '--cc': CLAN_META[rival.clan].color } as React.CSSProperties}
              >
                <img
                  src={REBIRTH_DELUXE_ASSETS.castles[rival.clan]}
                  alt={`${CLAN_META[rival.clan].name} Castle`}
                  className="rb-cutscene-piece"
                />
                <strong>{rival.name}</strong>
                <span>Ousted</span>
              </div>
            </div>
          ) : event.kind === 'castle-claimed' ? (
            <div className="rb-cutscene-hero">
              <img
                src={REBIRTH_DELUXE_ASSETS.castles[actor.clan]}
                alt={`${CLAN_META[actor.clan].name} Castle`}
                className="rb-cutscene-piece is-lg"
              />
              <img
                src={tileArt(actor.clan, 'back')}
                alt={CLAN_META[actor.clan].name}
                className="rb-cutscene-tok"
              />
            </div>
          ) : event.kind === 'cathedral' ? (
            <div className="rb-cutscene-hero">
              <img
                src={REBIRTH_DELUXE_ASSETS.cathedrals[actor.clan]}
                alt={`${CLAN_META[actor.clan].name} Cathedral`}
                className="rb-cutscene-piece is-lg"
              />
              {event.missionId ? (
                <img
                  src={
                    canRevealPrivateMission
                      ? missionArt(event.missionId)
                      : game.mapId === 'scotland'
                      ? SCOTLAND_MISSION_BACK
                      : IRELAND_MISSION_BACK
                  }
                  alt={canRevealPrivateMission ? scotlandMissionById(event.missionId).title : 'Secret Mission'}
                  className="rb-cutscene-mission-img"
                />
              ) : null}
            </div>
          ) : event.kind === 'tower' && event.towerBonus ? (
            <div className="rb-cutscene-hero">
              <img
                src={towerBonusArt(event.towerBonus)}
                alt={TOWER_BONUS_META[event.towerBonus].name}
                className="rb-cutscene-piece is-lg"
              />
              <img
                src={tileArt(actor.clan, 'back')}
                alt={CLAN_META[actor.clan].name}
                className="rb-cutscene-tok"
              />
            </div>
          ) : event.kind === 'public-mission' && event.missionId ? (
            <div className="rb-cutscene-hero">
              <img
                src={missionArt(event.missionId)}
                alt={irelandMissionById(event.missionId).title}
                className="rb-cutscene-mission-img"
              />
              <img
                src={tileArt(actor.clan, 'back')}
                alt={CLAN_META[actor.clan].name}
                className="rb-cutscene-tok"
              />
            </div>
          ) : (
            <div className="rb-cutscene-hero">
              {game.players.map((p) => (
                <div key={p.id} className="rb-cutscene-mini-clan">
                  <img
                    src={tileArt(p.clan, 's3')}
                    alt={CLAN_META[p.clan].name}
                    className="rb-cutscene-tok"
                  />
                  <span style={{ color: CLAN_META[p.clan].color }}>{p.name}</span>
                </div>
              ))}
            </div>
          )}

          {event.vpDelta > 0 && (
            <div className="rb-cutscene-vp-pill">
              +{event.vpDelta} VP to {actor.name}
            </div>
          )}
        </div>

        {/* Details */}
        {event.details.filter(Boolean).length > 0 && (
          <div className="rb-cutscene-details">
            {event.details.filter(Boolean).map((line, i) => (
              <div key={i}>• {line}</div>
            ))}
          </div>
        )}

        <div className="rb-cutscene-foot">
          <button
            type="button"
            className="rb-link"
            onClick={() => {
              onDisableCutscenes();
              onClose();
            }}
            title="Turn off event cutscenes for streamlined direct-on-board play (can re-enable in Menu anytime)"
          >
            Prefer faster play? Turn Cutscenes Off
          </button>
          <AutoCloseSwitch sceneKey={sceneKey} />
          {isPhone ? (
            <button type="button" className="rb-btn" onClick={onTogglePeek}>
              <Eye size={15} /> Peek Board
            </button>
          ) : null}
          <button type="button" className="rb-go" onClick={onClose}>
            Continue <kbd className="rb-kbd is-dark">Enter</kbd>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== HEX / LANDMARK INSPECTOR POP-UP ==================== */

export const RebirthSpaceInspector: React.FC<{
  game: RebirthState;
  hex: HexDef;
  isLegal: boolean;
  activeTileKind: TileKind | null;
  onPlaceHere: () => void;
  onClose: () => void;
}> = ({ game, hex, isLegal, activeTileKind, onPlaceHere, onClose }) => {
  const map = mapById(game.mapId);
  const placed = game.board[hex.id];
  const castleOwner = hex.terrain === 'castle' ? game.castleOwners[hex.id] : undefined;
  const cathStack = hex.terrain === 'cathedral' ? game.cathedralStacks[hex.id] ?? [] : [];
  const towerBonus = hex.terrain === 'tower' ? game.towerBonuses[hex.id] : undefined;
  const settlement = hex.settlementId
    ? map.settlements.find((s) => s.id === hex.settlementId)
    : undefined;

  const castleStandings =
    hex.terrain === 'castle'
      ? game.players.map((p) => {
          let total = 0;
          let farms = 0;
          for (const n of map.neighbors[hex.id] ?? []) {
            const pt = game.board[n];
            if (pt && pt.owner === p.id) {
              total += 1;
              if (pt.kind === 'energy' || pt.kind === 'food') farms += 1;
            }
          }
          return { player: p, total, farms, isOwner: castleOwner === p.id };
        })
      : [];

  const settlementStandings = settlement
    ? game.players.map((p) => {
        let inf = 0;
        for (const hid of settlement.hexIds) {
          const pt = game.board[hid];
          if (pt && pt.owner === p.id) {
            const val = pt.kind === 's4' ? 4 : pt.kind === 's3' ? 3 : pt.kind === 's2' ? 2 : 1;
            inf += val;
          }
        }
        return { player: p, inf };
      })
    : [];

  const filledSettHexes = settlement
    ? settlement.hexIds.filter((id) => Boolean(game.board[id])).length
    : 0;

  return (
    <div className="rb-space-popup" role="dialog" aria-label={`Inspect ${hex.name ?? hex.terrain}`}>
      <div className="rb-space-popup-head">
        <div className="rb-space-title-wrap">
          <MapPin size={16} color="#f0be4a" />
          <div>
            <strong>{hex.name ?? `${hex.terrain.toUpperCase()} HEX`}</strong>
            <small>
              {hex.terrain.toUpperCase()}
              {hex.port ? ' • +1 Port / Offshore Farm' : ''}
              {hex.englishBorder ? ' • English Border' : ''}
              {hex.coastline ? ' • Coastline' : ''}
            </small>
          </div>
        </div>
        <button type="button" className="rb-modal-close" onClick={onClose} aria-label="Close inspector">
          <X size={15} />
        </button>
      </div>

      {/* Sculpted Pieces on This Space */}
      <div className="rb-space-pieces">
        {placed ? (
          <div className="rb-space-piece-row">
            <img
              src={tileArt(placed.clan, placed.kind === 'blocked' ? 'back' : placed.kind)}
              alt={placed.kind}
              className="rb-space-piece-img"
            />
            <div>
              <strong>
                {placed.kind === 'blocked'
                  ? 'Neutral 2P Blocker Tile'
                  : `${game.players[placed.owner]?.name} — ${tileLabel(placed.kind)}`}
              </strong>
              <small>
                {placed.kind === 'blocked'
                  ? 'Occupies this space in 2-player games (0 influence)'
                  : CLAN_META[placed.clan].name}
              </small>
            </div>
          </div>
        ) : hex.terrain === 'castle' ? (
          <div className="rb-space-piece-row">
            {castleOwner !== undefined ? (
              <img
                src={REBIRTH_DELUXE_ASSETS.castles[game.players[castleOwner]!.clan]}
                alt="Castle"
                className="rb-space-piece-img"
              />
            ) : (
              <Castle size={34} color="#f0be4a" />
            )}
            <div>
              <strong>
                {castleOwner !== undefined
                  ? `Controlled by ${game.players[castleOwner]!.name} (+5 VP)`
                  : 'Unclaimed Castle (+5 VP)'}
              </strong>
              <small>
                {hex.tiebreaker === 1
                  ? 'Primary Tiebreaker Castle (#1)'
                  : hex.tiebreaker === 2
                  ? 'Secondary Tiebreaker Castle (#2)'
                  : 'Majority of adjacent tiles (tie-broken by adjacent Farms)'}
              </small>
            </div>
          </div>
        ) : hex.terrain === 'cathedral' ? (
          <div className="rb-space-piece-row">
            {cathStack.length > 0 ? (
              <div className="rb-space-piece-stack">
                {cathStack.map((seat) => (
                  <img
                    key={seat}
                    src={REBIRTH_DELUXE_ASSETS.cathedrals[game.players[seat]!.clan]}
                    alt={game.players[seat]!.name}
                    className="rb-space-piece-img is-sm"
                  />
                ))}
              </div>
            ) : (
              <Sparkles size={32} color="#76c87a" />
            )}
            <div>
              <strong>Cathedral ({cathStack.length} clan{cathStack.length === 1 ? '' : 's'} visited)</strong>
              <small>Place adjacent to place your Cathedral piece and draw 1 secret Mission Card.</small>
            </div>
          </div>
        ) : hex.terrain === 'tower' && towerBonus ? (
          <div className="rb-space-piece-row">
            <img
              src={towerBonusArt(towerBonus)}
              alt={TOWER_BONUS_META[towerBonus].name}
              className="rb-space-piece-img"
            />
            <div>
              <strong>{TOWER_BONUS_META[towerBonus].name}</strong>
              <small>{TOWER_BONUS_META[towerBonus].detail}</small>
            </div>
          </div>
        ) : (
          <div className="rb-muted">
            Empty {hex.terrain} space{isLegal && activeTileKind ? ` — Legal target for ${tileLabel(activeTileKind)}!` : '.'}
          </div>
        )}
      </div>

      {/* Live Castle Majority Breakdown */}
      {hex.terrain === 'castle' && (
        <div className="rb-space-standings">
          <span className="rb-kicker">Adjacent Majority Standings</span>
          {castleStandings.map(({ player, total, farms, isOwner }) => (
            <div key={player.id} className={`rb-standing-row ${isOwner ? 'is-lead' : ''}`}>
              <span style={{ color: CLAN_META[player.clan].color }}>
                {isOwner ? '👑 ' : ''}
                {player.name}
              </span>
              <span>
                <b>{total}</b> tiles ({farms} farms)
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Live Settlement Breakdown */}
      {settlement && (
        <div className="rb-space-standings">
          <span className="rb-kicker">
            {settlement.size.toUpperCase()} SETTLEMENT ({filledSettHexes}/{settlement.hexIds.length} FILLED)
          </span>
          <small className="rb-muted">
            {settlement.size === 'small'
              ? 'Scores tile influence immediately.'
              : settlement.size === 'medium'
              ? 'Payout: 5 / 3 VP (8 VP solo sweep)'
              : settlement.size === 'large'
              ? 'Payout: 8 / 5 VP (13 VP solo sweep)'
              : 'Payout: 12 / 8 / 5 VP (25 VP solo sweep)'}
          </small>
          {settlementStandings
            .filter((s) => s.inf > 0)
            .map(({ player, inf }) => (
              <div key={player.id} className="rb-standing-row">
                <span style={{ color: CLAN_META[player.clan].color }}>{player.name}</span>
                <span>
                  <b>{inf}</b> influence
                </span>
              </div>
            ))}
        </div>
      )}

      {isLegal && activeTileKind && (
        <button type="button" className="rb-go" style={{ width: '100%' }} onClick={onPlaceHere}>
          Place {tileLabel(activeTileKind)} Here <kbd className="rb-kbd is-dark">Enter</kbd>
        </button>
      )}
    </div>
  );
};

/* ==================== KEYBOARD HOTKEYS CHEAT SHEET ==================== */

export const RebirthHotkeysModal: React.FC<{
  /** The TV has its own few keys; moves happen on the phones. */
  tv?: boolean;
  onClose: () => void;
}> = ({ tv, onClose }) => {
  const groups: { title: string; items: [string, string][] }[] = tv ? [
    {
      title: 'TV keys',
      items: [
        ['Q', 'Show the join code'],
        ['F', 'Full screen'],
        ['V', 'Cutscenes on or off'],
        ['P', 'Look at the map during a cutscene'],
        ['G', 'Scoring and tips'],
        ['?', 'This list'],
        ['Esc', 'Close a pop-up'],
      ],
    },
  ] : [
    {
      title: 'Board Navigation & Placement',
      items: [
        ['↑ ↓ ← →', 'Move keyboard hex cursor to nearest legal hex in that direction'],
        ['Tab / Shift+Tab', 'Cycle through all legal hexes'],
        ['Enter / Space', 'Place active tile on the focused hex (or confirm popup)'],
        ['1 – 3', 'Select tile in hand (Draw-3 Tower) or pick Public Mission'],
      ],
    },
    {
      title: 'Inspect, Panels, Cutscenes & Helpers',
      items: [
        ['I', 'Inspect focused hex / landmark details'],
        ['H', 'Tuck / expand floating bottom Tile Hand tray'],
        ['M', 'Toggle Missions drawer (Private & Ireland Public Missions)'],
        ['L', 'Toggle Chronicle log drawer'],
        ['R', 'Peek / hide your private Clan Board reserve tiles'],
        ['P', 'Toggle Peek Board during scoring / castle cutscenes'],
        ['C', 'Toggle Event Cutscenes ON / OFF'],
        ['Esc', 'Close inspector, drawer, cutscene, or return from Peek Board'],
      ],
    },
    {
      title: 'Camera Zoom & Reference',
      items: [
        ['+ / - / 0', 'Zoom board in, out, or reset to 100%'],
        ['Ctrl + Scroll', 'Smooth focal-point zoom on the map'],
        ['Right-Drag', 'Pan around when zoomed in'],
        ['?', 'Toggle this Keyboard Hotkeys guide'],
        ['G', 'Toggle Scoring, Tips & Player Aids pop-up'],
      ],
    },
  ];

  return (
    <div className="rb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Keyboard Hotkeys">
      <div className="rb-hotkeys-card" onClick={(e) => e.stopPropagation()}>
        <header className="rb-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={18} color="#f0be4a" />
            <div>
              <h3>Rebirth Keyboard Hotkeys</h3>
              <p>{tv ? 'Players move from their phones' : 'Play Scotland & Ireland with minimal mouse movement'}</p>
            </div>
          </div>
          <button type="button" className="rb-modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="rb-hotkeys-body">
          {groups.map((g) => (
            <div key={g.title} className="rb-hotkeys-group">
              <span className="rb-kicker">{g.title}</span>
              <div className="rb-hotkeys-list">
                {g.items.map(([keys, desc]) => (
                  <div key={keys} className="rb-hotkey-row">
                    <kbd className="rb-kbd is-lg">{keys}</kbd>
                    <span>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ==================== TOGGLEABLE SCORING, TIPS & AIDS POP-UP ==================== */

export const RebirthGuideModal: React.FC<{
  mapId: MapId;
  onClose: () => void;
}> = ({ mapId, onClose }) => {
  const [tab, setTab] = useState<'scoring' | 'tips' | 'aids'>('scoring');
  const isTouch = useIsTouch();
  const [aidImg, setAidImg] = useState<'ties' | 'towers' | 'board'>('ties');

  return (
    <div
      className="rb-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rebirth Scoring & Tips Guide"
    >
      <div className="rb-guide-card" onClick={(e) => e.stopPropagation()}>
        <header className="rb-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <BookOpen size={18} color="#f0be4a" />
            <div>
              <h3>Rebirth Scoring, Tips &amp; Rules</h3>
              <p>
                {mapId === 'scotland' ? 'Scotland (Classic)' : 'Ireland (Advanced)'}
                {isTouch ? null : (
                  <>
                    {' '}
                    · Toggle anytime with <kbd className="rb-kbd">G</kbd>
                  </>
                )}
              </p>
            </div>
          </div>
          <button type="button" className="rb-modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="rb-modal-tabs">
          <button
            type="button"
            className={tab === 'scoring' ? 'rb-btn rb-btn-sm is-on' : 'rb-btn rb-btn-sm'}
            onClick={() => setTab('scoring')}
          >
            <Trophy size={13} /> Scoring Metrics
          </button>
          <button
            type="button"
            className={tab === 'tips' ? 'rb-btn rb-btn-sm is-on' : 'rb-btn rb-btn-sm'}
            onClick={() => setTab('tips')}
          >
            <Lightbulb size={13} /> Tips &amp; Controls
          </button>
          <button
            type="button"
            className={tab === 'aids' ? 'rb-btn rb-btn-sm is-on' : 'rb-btn rb-btn-sm'}
            onClick={() => setTab('aids')}
          >
            <BookOpen size={13} /> Official Aids
          </button>
        </div>

        {tab === 'scoring' && (
          <div className="rb-guide-grid">
            <div className="rb-guide-tile">
              <div className="rb-guide-icons">
                <img src={tileArt('orange', 'food')} alt="Food Farm" />
                <img src={tileArt('blue', 'energy')} alt="Energy Farm" />
              </div>
              <div>
                <strong>Food &amp; Energy Farm Chains</strong>
                <p>
                  Place on matching terrain or blank meadows. Score <b>1 VP per tile</b> in your entire
                  connected cluster of the same Farm type, plus <b>+1 VP</b> on Port / Offshore Farm hexes!
                </p>
              </div>
            </div>

            <div className="rb-guide-tile">
              <div className="rb-guide-icons">
                <img src={tileArt('orange', 's2')} alt="Settlement" />
                <img src={tileArt('beige', 's4')} alt="Settlement" />
              </div>
              <div>
                <strong>Settlement Majority Payouts</strong>
                <div className="rb-payout-pills">
                  <span>Small (1): Tile Value</span>
                  <span>Medium (2): <b>5 / 3</b> (8 solo)</span>
                  <span>Large (3): <b>8 / 5</b> (13 solo)</span>
                  {mapId === 'ireland' && (
                    <span>Sprawling (4+): <b>12 / 8 / 5</b> (25 solo)</span>
                  )}
                </div>
                <p style={{ marginTop: 4 }}>
                  Incomplete settlements score <b>1 VP per tile</b> at game end. On ties, the{' '}
                  <b>completing player loses</b>; other ties go clockwise.
                </p>
              </div>
            </div>

            <div className="rb-guide-tile">
              <div className="rb-guide-icons">
                <img src={REBIRTH_DELUXE_ASSETS.castles.orange} alt="Castle" />
              </div>
              <div>
                <strong>Castle Control (+5 VP Each)</strong>
                <p>
                  Hold the most tiles adjacent to a Castle (ties broken by adjacent <b>Farms</b>).
                  Control shifts immediately whenever another clan beats your count!{' '}
                  {mapId === 'scotland'
                    ? 'Edinburgh (#1) and Stirling (#2) break Final Score ties.'
                    : 'Blarney (#1) and Hill of Tara (#2) break Final Score ties.'}
                </p>
              </div>
            </div>

            <div className="rb-guide-tile">
              <div className="rb-guide-icons">
                {mapId === 'scotland' ? (
                  <img src={REBIRTH_DELUXE_ASSETS.cathedrals.blue} alt="Cathedral" />
                ) : (
                  <img src={towerBonusArt('extra-tile')} alt="Round Tower" />
                )}
              </div>
              <div>
                <strong>
                  {mapId === 'scotland'
                    ? 'Cathedrals & Secret Missions'
                    : 'Round Towers & Public Missions'}
                </strong>
                <p>
                  {mapId === 'scotland'
                    ? 'Place adjacent to any Cathedral to place your Cathedral piece and draw a secret Mission card scored at game end.'
                    : 'Place adjacent to Round Towers to trigger bonus tiles (Draw-3, Place 2nd Tile, x2 Doubling Marker, +3 VP, Private Mission, or 13-VP 3-Tower set).'}
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === 'tips' && (
          <div className="rb-guide-tips">
            <div className="rb-tip-row">
              <Lightbulb size={15} color="#f0be4a" />
              <span>
                <b>{isTouch ? 'Tap' : 'Click'} any Castle, Cathedral, Tower, or occupied hex</b> to pop up live majority
                standings and piece breakdowns without cluttering the map.
              </span>
            </div>
            <div className="rb-tip-row">
              <Lightbulb size={15} color="#f0be4a" />
              <span>
                <b>Chain farms early</b> — each additional connected Food or Energy Farm scores the
                entire chain again, snowballing into 4–8 VP per turn!
              </span>
            </div>
            <div className="rb-tip-row">
              <Lightbulb size={15} color="#f0be4a" />
              <span>
                <b>Beware completing tied settlements</b> — the player who places the final tile loses
                all ties, so force rivals to finish contested Medium/Large settlements.
              </span>
            </div>
            <div className="rb-tip-row">
              <Lightbulb size={15} color="#f0be4a" />
              {isTouch ? (
                <span>
                  <b>Map</b>: drag with one finger to move, pinch to zoom. Use{' '}
                  <b>Menu → Event Cutscenes</b> to turn cutscenes ON/OFF.
                </span>
              ) : (
                <span>
                  <b>Camera &amp; Keyboard</b>: Use <b>Ctrl+Scroll</b> (or <b>+ / - / 0</b>) to zoom into
                  the island, <b>Right-Drag</b> to pan, <b>Arrows / Tab + Enter</b> to place tiles from
                  the keyboard, and <b>Menu → Event Cutscenes</b> to toggle cutscenes ON/OFF.
                </span>
              )}
            </div>
          </div>
        )}

        {tab === 'aids' && (
          <div className="rb-guide-aids">
            <div className="rb-modal-tabs" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={aidImg === 'ties' ? 'rb-btn rb-btn-xs is-on' : 'rb-btn rb-btn-xs'}
                onClick={() => setAidImg('ties')}
              >
                Resolving Ties
              </button>
              <button
                type="button"
                className={aidImg === 'towers' ? 'rb-btn rb-btn-xs is-on' : 'rb-btn rb-btn-xs'}
                onClick={() => setAidImg('towers')}
              >
                Ireland Towers
              </button>
              <button
                type="button"
                className={aidImg === 'board' ? 'rb-btn rb-btn-xs is-on' : 'rb-btn rb-btn-xs'}
                onClick={() => setAidImg('board')}
              >
                Full Official Board
              </button>
            </div>
            <div className="rb-modal-body">
              <img
                src={
                  aidImg === 'ties'
                    ? AID_TIES_ART
                    : aidImg === 'towers'
                    ? AID_TOWERS_ART
                    : BOARD_ART[mapId]
                }
                alt="Rebirth Player Aid"
                className="rb-modal-img"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
