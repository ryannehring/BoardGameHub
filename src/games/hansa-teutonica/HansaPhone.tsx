import React from 'react';
import { Check, Coins, Compass, Flag, Info, Move, Network, Sparkles, Swords, X } from 'lucide-react';
import type { PanZoomRect } from '../../hub/PanZoomStage';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META,
  ACTION_TRACK_VALUES,
  ALL_ABILITY_TRACKS,
  BONUS_MARKER_META,
  BURSA_TRACK_VALUES,
  CITIES,
  CITY_BY_ID,
  CLAVIS_TRACK_VALUES,
  LIBER_TRACK_VALUES,
  PRIVILEGE_META,
  PRIVILEGIUM_TRACK_VALUES,
  ROUTE_BY_ID,
  scoreBonusMarkersCount,
} from './data';
import {
  getCityController,
  getEligibleBonusPlacementRoutes,
  getLargestConnectedNetwork,
  getPlayerBursaMax,
  getPlayerById,
  getPlayerClavisMultiplier,
  getPlayerLiberMax,
  isRouteCompleteForPlayer,
} from './engine';
import type { BoardInteractionMode, PhoneHit } from './HansaBoard';
import type { AbilityTrack, BonusMarker, HansaPlayer, HansaState, PieceType } from './types';

/* ------------------------------------------------------------------ map framing */

/** Content rectangle holding whole routes (both cities and the curve between them). */
export function routesRect(routeIds: string[]): PanZoomRect | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const id of routeIds) {
    const r = ROUTE_BY_ID[id];
    for (const cid of [r.from, r.to]) {
      xs.push(CITY_BY_ID[cid].x);
      ys.push(CITY_BY_ID[cid].y);
    }
    for (const [x, y] of r.waypoints ?? []) {
      xs.push(x);
      ys.push(y);
    }
  }
  if (xs.length === 0) return null;
  const x = Math.min(...xs) - 64;
  const y = Math.min(...ys) - 80; // room for the zoom buttons
  return { x, y, width: Math.max(...xs) + 70 - x, height: Math.max(...ys) + 52 - y };
}

export function cityRect(cityId: string): PanZoomRect {
  const c = CITY_BY_ID[cityId];
  return { x: c.x - 170, y: c.y - 140, width: 340, height: 280 };
}

/* ------------------------------------------------------------------ what a tap means */

export interface PhoneTargetInfo {
  title: string;
  detail: string;
  cta?: {
    label: string;
    act: 'slot' | 'claim' | 'bonus-route' | 'city' | 'inspect';
    routeId?: string;
    slotIndex?: number;
    cityId?: string;
    disabled?: boolean;
    quiet?: boolean;
  };
}

const pieceName = (t: PieceType) => (t === 'merchant' ? 'disc' : 'cube');

/** The space a selection really points at: placing walks on to the next free post of the same route. */
export function resolveSlot(state: HansaState, hit: PhoneHit, wantsEmpty: boolean): number {
  if (hit.kind !== 'slot') return -1;
  if (!wantsEmpty) return hit.slotIndex;
  const slots = state.routeSpaces[hit.routeId];
  return slots[hit.slotIndex] === null ? hit.slotIndex : slots.findIndex((s) => s === null);
}

export function describeTarget(
  state: HansaState,
  hit: PhoneHit,
  mode: BoardInteractionMode,
  actor: HansaPlayer | null,
  pieceType: PieceType
): PhoneTargetInfo {
  const prompt = state.pendingPrompt;

  if (hit.kind === 'city') {
    const city = CITY_BY_ID[hit.cityId];
    const offices = state.cityOffices[city.id] ?? [];
    const ctrlId = getCityController(state, city.id);
    const ctrl = ctrlId ? `${getPlayerById(state, ctrlId).name} controls it` : 'No one controls it';
    const detail = `${offices.filter(Boolean).length}/${offices.length} offices filled · ${ctrl}`;
    if (actor && !prompt && mode === 'bonus-extra-post') {
      return {
        title: `Annex in ${city.name}`,
        detail: `Uses the marker and 1 ${pieceName(pieceType)} from your Supply. ${ctrl}.`,
        cta: { label: 'Place annex', act: 'city', cityId: city.id },
      };
    }
    if (actor && !prompt && mode === 'bonus-exchange') {
      const ok = offices.some(
        (o, i) => o && offices[i + 1] && (o.ownerId === actor.id || offices[i + 1]!.ownerId === actor.id)
      );
      return {
        title: city.name,
        detail: ok ? detail : 'No swap here: needs 2 filled offices side by side, one of them yours.',
        cta: ok ? { label: 'Swap here…', act: 'city', cityId: city.id } : undefined,
      };
    }
    return {
      title: city.name,
      detail: city.upgradeTrack ? `Upgrades ${ABILITY_META[city.upgradeTrack].name} · ${detail}` : detail,
      cta: { label: 'Details', act: 'inspect', cityId: city.id, quiet: true },
    };
  }

  const route = ROUTE_BY_ID[hit.routeId];
  const slots = state.routeSpaces[route.id];
  const title = `${CITY_BY_ID[route.from].name} – ${CITY_BY_ID[route.to].name}`;
  const marker = state.routeBonusMarkers[route.id];
  const markerTag = marker ? ` · Marker: ${BONUS_MARKER_META[marker.kind].shortTitle}` : '';
  const filled = slots.filter(Boolean).length;
  const empty = resolveSlot(state, hit, true);

  if (actor && prompt?.kind === 'displace-relocate') {
    const ok = prompt.allowedRouteIds.includes(route.id) && empty >= 0;
    return {
      title,
      detail: ok
        ? `Your ${pieceName(prompt.remainingPieces[0])} goes here · ${prompt.remainingPieces.length} left to place`
        : 'Not allowed: choose a glowing route next to the one you were bumped from.',
      cta: ok ? { label: 'Place here', act: 'slot', routeId: route.id, slotIndex: empty } : undefined,
    };
  }
  if (actor && prompt?.kind === 'place-replacement-bonus') {
    const ok = getEligibleBonusPlacementRoutes(state).includes(route.id);
    return {
      title,
      detail: ok
        ? `New marker here: ${BONUS_MARKER_META[prompt.markersToPlace[0].kind].shortTitle}`
        : marker
        ? 'This route already has a marker.'
        : 'Both cities here are complete.',
      cta: ok ? { label: 'Put marker', act: 'bonus-route', routeId: route.id } : undefined,
    };
  }

  if (actor && !prompt) {
    const noActions = state.actionsRemaining < 1;
    if ((mode === 'place' || mode === 'claim') && isRouteCompleteForPlayer(state, route.id, actor.id)) {
      const pays = [route.from, route.to].map((cid) => {
        const id = getCityController(state, cid);
        return id ? `${CITY_BY_ID[cid].name} +1 PP ${id === actor.id ? 'you' : getPlayerById(state, id).name}` : null;
      });
      const payText = pays.filter(Boolean).join(', ') || 'no city control PP';
      return {
        title,
        detail: noActions ? 'Complete! No actions left: claim it next turn.' : `All yours · ${payText}${markerTag}`,
        cta: { label: 'Claim route', act: 'claim', routeId: route.id, disabled: noActions },
      };
    }
    if (mode === 'place') {
      const supply = actor.supplyTraders + actor.supplyMerchants;
      if (empty < 0) return { title, detail: `Route is full${markerTag}. Use Displace to bump a rival.` };
      return {
        title,
        detail: noActions
          ? `No actions left this turn${markerTag}`
          : supply < 1
          ? 'Your Supply is empty: take Income first.'
          : `${filled}/${slots.length} filled${markerTag}`,
        cta: {
          label: `Place ${pieceName(pieceType)}`,
          act: 'slot',
          routeId: route.id,
          slotIndex: empty,
          disabled: noActions || supply < 1,
        },
      };
    }
    if (mode === 'displace') {
      const victim = slots[hit.slotIndex];
      if (!victim || victim.ownerId === actor.id) {
        return { title, detail: 'Tap a rival piece on this route.' };
      }
      const extra = victim.pieceType === 'merchant' ? 2 : 1;
      const supply = actor.supplyTraders + actor.supplyMerchants;
      const short = supply < 1 + extra;
      return {
        title: `Bump this ${pieceName(victim.pieceType)}`,
        detail: short
          ? `Needs ${1 + extra} pieces in your Supply (you have ${supply}).`
          : `${getPlayerById(state, victim.ownerId).name} · costs your piece + ${extra} extra`,
        cta: {
          label: 'Displace…',
          act: 'slot',
          routeId: route.id,
          slotIndex: hit.slotIndex,
          disabled: short || noActions,
        },
      };
    }
    if (mode === 'claim') {
      return { title, detail: `Not complete: all ${slots.length} spaces must hold your pieces.` };
    }
  }

  return {
    title,
    detail: marker
      ? `${filled}/${slots.length} filled · ${BONUS_MARKER_META[marker.kind].title} marker`
      : `${filled}/${slots.length} filled · No bonus marker`,
  };
}

/* ------------------------------------------------------------------ prompt / confirm bar */

export interface PhoneBarButton {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  quiet?: boolean;
}

export const PhoneBar: React.FC<{
  tone: 'human' | 'ai' | 'warn';
  title: string;
  detail?: string;
  error?: string | null;
  primary?: PhoneBarButton | null;
  onCancel?: (() => void) | null;
}> = ({ tone, title, detail, error, primary, onCancel }) => (
  <div className={`ht-phone-bar is-${tone}`}>
    <div className="ht-phone-bar-text" role="status" aria-live="polite">
      <strong>{title}</strong>
      {error ? <span className="is-error">{error}</span> : detail ? <span>{detail}</span> : null}
    </div>
    {primary && (
      <button
        type="button"
        className={`ht-phone-cta${primary.quiet ? ' is-quiet' : ''}`}
        disabled={primary.disabled}
        onClick={primary.onClick}
      >
        {primary.quiet ? <Info size={15} /> : <Check size={15} />}
        {primary.label}
      </button>
    )}
    {onCancel && (
      <button type="button" className="ht-phone-cancel" onClick={onCancel} aria-label="Cancel">
        <X size={18} />
      </button>
    )}
  </div>
);

/* ------------------------------------------------------------------ dock */

export interface PhoneDockProps {
  state: HansaState;
  me: HansaPlayer;
  canAct: boolean;
  mode: BoardInteractionMode;
  pieceType: PieceType;
  hasClaimable: boolean;
  hasRivalPieces: boolean;
  hasOwnPieces: boolean;
  onPieceType: (t: PieceType) => void;
  onMode: (m: 'place' | 'displace' | 'move' | 'claim') => void;
  onIncome: () => void;
  onEndTurn: () => void;
  onOpenDesk: () => void;
}

export const PhoneDock: React.FC<PhoneDockProps> = ({
  state,
  me,
  canAct,
  mode,
  pieceType,
  hasClaimable,
  hasRivalPieces,
  hasOwnPieces,
  onPieceType,
  onMode,
  onIncome,
  onEndTurn,
  onOpenDesk,
}) => {
  const free = canAct && !state.pendingPrompt;
  const n = state.actionsRemaining;
  const acting = free && n > 0;
  const supply = me.supplyTraders + me.supplyMerchants;
  const stock = me.stockTraders + me.stockMerchants;
  const bursa = getPlayerBursaMax(me);
  const unused = me.bonusMarkers.filter((b) => !b.used).length;
  const spent = free && n < 1 ? 'No actions' : null;

  const acts: Array<{
    id: string;
    icon: React.ReactNode;
    label: string;
    sub: string;
    on: boolean;
    active?: boolean;
    ready?: boolean;
    run: () => void;
  }> = [
    {
      id: 'place',
      icon: <Compass size={15} />,
      label: 'Place',
      sub: spent ?? (supply ? `${supply} in Supply` : 'Supply empty'),
      on: acting && supply > 0,
      active: mode === 'place',
      run: () => onMode('place'),
    },
    {
      id: 'displace',
      icon: <Swords size={15} />,
      label: 'Displace',
      sub: spent ?? (!hasRivalPieces ? 'No rivals yet' : supply < 2 ? 'Needs 2 pieces' : 'Bump a rival'),
      on: acting && hasRivalPieces && supply > 1,
      active: mode === 'displace',
      run: () => onMode('displace'),
    },
    {
      id: 'move',
      icon: <Move size={15} />,
      label: 'Move',
      sub: spent ?? (hasOwnPieces ? `Up to ${getPlayerLiberMax(me)} pieces` : 'None on map'),
      on: acting && hasOwnPieces,
      active: mode === 'move',
      run: () => onMode('move'),
    },
    {
      id: 'income',
      icon: <Coins size={15} />,
      label: 'Income',
      sub: spent ?? (stock ? (bursa >= 99 ? 'Hire all' : `Hire up to ${bursa}`) : 'Stock empty'),
      on: acting && stock > 0,
      run: onIncome,
    },
    {
      id: 'claim',
      icon: <Flag size={15} />,
      label: 'Claim',
      sub: hasClaimable && canAct ? spent ?? 'Route ready!' : 'No full route',
      on: acting && hasClaimable,
      active: mode === 'claim',
      ready: hasClaimable,
      run: () => onMode('claim'),
    },
    {
      id: 'end',
      icon: null,
      label: 'End Turn',
      sub: free ? `${n} action${n === 1 ? '' : 's'} left` : canAct ? 'Choose first' : 'Not your turn',
      on: free,
      ready: n === 0,
      run: onEndTurn,
    },
  ];

  return (
    <section className="ht-phone-dock" aria-label="Your pieces and actions">
      <div className="ht-phone-supply">
        {(['trader', 'merchant'] as PieceType[]).map((t) => {
          const count = t === 'trader' ? me.supplyTraders : me.supplyMerchants;
          return (
            <button
              key={t}
              type="button"
              className={`ht-phone-piece${pieceType === t ? ' is-selected' : ''}`}
              aria-pressed={pieceType === t}
              aria-label={`Use ${pieceName(t)}s, ${count} in Supply`}
              onClick={() => onPieceType(t)}
            >
              <img src={(t === 'trader' ? HANSA_ASSETS.cubes : HANSA_ASSETS.discs)[me.colorId]} alt="" />
              <strong>{count}</strong>
              <span>{pieceName(t)}</span>
            </button>
          );
        })}
        <span className="ht-phone-stock">
          Stock
          <strong>
            {me.stockTraders}▪ {me.stockMerchants}●
          </strong>
        </span>
        <button type="button" className={`ht-phone-desk-btn${unused ? ' has-markers' : ''}`} onClick={onOpenDesk}>
          My Desk
          {unused > 0 && (
            <em>
              <Sparkles size={12} /> {unused} to use
            </em>
          )}
        </button>
      </div>
      <div className="ht-phone-acts">
        {acts.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`ht-phone-act is-${a.id}${a.active && a.on ? ' is-active' : ''}${a.ready && a.on ? ' is-ready' : ''}`}
            disabled={!a.on}
            onClick={a.run}
          >
            <strong>
              {a.icon} {a.label}
            </strong>
            <span>{a.sub}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ writing desk sheet */

const TRACK_LABELS: Record<AbilityTrack, string[]> = {
  clavis: CLAVIS_TRACK_VALUES.map((v) => `${v}×`),
  privilegium: PRIVILEGIUM_TRACK_VALUES.map((c) => PRIVILEGE_META[c].label[0]),
  liber: LIBER_TRACK_VALUES.map(String),
  actions: ACTION_TRACK_VALUES.map(String),
  bursa: BURSA_TRACK_VALUES.map((v) => (v >= 99 ? 'All' : String(v))),
};

export const PhoneDeskSheet: React.FC<{
  state: HansaState;
  player: HansaPlayer;
  /** This player may spend markers right now. */
  canSpend: boolean;
  isMine: boolean;
  networkShown: boolean;
  onShowNetwork: () => void;
  onUseMarker: (m: BonusMarker) => void;
  onClose: () => void;
}> = ({ state, player, canSpend, isMine, networkShown, onShowNetwork, onUseMarker, onClose }) => {
  const net = getLargestConnectedNetwork(state, player.id);
  const controlled = CITIES.filter((c) => getCityController(state, c.id) === player.id);
  return (
    <div
      className="ht-modal-backdrop ht-phone-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name}'s Writing Desk`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ht-phone-sheet" style={{ ['--p-hex' as string]: player.colorHex }}>
        <div className="ht-modal-head">
          <div>
            <span className="ht-modal-kicker">WRITING DESK</span>
            <h3>{player.name}</h3>
          </div>
          <button type="button" className="ht-icon-close" onClick={onClose} aria-label="Close Writing Desk">
            <X size={18} />
          </button>
        </div>
        <div className="ht-modal-body">
          <div className="ht-phone-facts">
            <span>
              <strong>{player.vp} PP</strong> prestige
            </span>
            <span>
              <strong>
                {player.supplyTraders}▪ {player.supplyMerchants}●
              </strong>{' '}
              supply
            </span>
            <span>
              <strong>
                {player.stockTraders}▪ {player.stockMerchants}●
              </strong>{' '}
              stock
            </span>
            <span>
              <strong>
                {net.size} × {getPlayerClavisMultiplier(player)}
              </strong>{' '}
              network
            </span>
          </div>
          <p className="ht-phone-cities">
            Controls {controlled.length === 0 ? 'no cities yet' : controlled.map((c) => c.name).join(', ')}.
          </p>
          <button type="button" className="ht-btn ht-phone-net-btn" onClick={onShowNetwork}>
            <Network size={15} /> {networkShown ? 'Hide network' : 'Show network on map'}
          </button>

          <h4 className="ht-phone-h4">
            Bonus Markers ({player.bonusMarkers.length})
            <em>+{scoreBonusMarkersCount(player.bonusMarkers.length)} PP at game end</em>
          </h4>
          {player.bonusMarkers.length === 0 && (
            <p className="ht-phone-cities">None yet. Claim a route that has a seal to collect one.</p>
          )}
          {player.bonusMarkers.map((bm) => (
            <div key={bm.id} className={`ht-phone-marker${bm.used ? ' is-used' : ''}`}>
              <img src={bm.gold ? HANSA_ASSETS.tokens.bonusGold : HANSA_ASSETS.tokens.bonusNormal} alt="" />
              <div>
                <strong>{BONUS_MARKER_META[bm.kind].title}</strong>
                <span>{bm.used ? 'Spent. Still counts at game end.' : BONUS_MARKER_META[bm.kind].description}</span>
              </div>
              {isMine && !bm.used && (
                <button
                  type="button"
                  className="ht-btn is-primary"
                  disabled={!canSpend}
                  onClick={() => onUseMarker(bm)}
                >
                  Use
                </button>
              )}
            </div>
          ))}
          {isMine && !canSpend && player.bonusMarkers.some((b) => !b.used) && (
            <p className="ht-phone-cities">Markers can be used on your own turn.</p>
          )}

          <h4 className="ht-phone-h4">Abilities</h4>
          {ALL_ABILITY_TRACKS.map((tr) => {
            const meta = ABILITY_META[tr];
            const level = player.desk[tr];
            return (
              <div key={tr} className="ht-phone-track">
                <div className="ht-phone-track-head">
                  <img src={HANSA_ASSETS.trackIcon(tr)} alt="" />
                  <strong>{meta.name}</strong>
                  <span>upgrade in {meta.cityName}</span>
                </div>
                <div className="ht-phone-track-slots">
                  {TRACK_LABELS[tr].map((label, idx) => {
                    const covered = idx > level;
                    const priv = tr === 'privilegium' ? PRIVILEGE_META[PRIVILEGIUM_TRACK_VALUES[idx]] : null;
                    return (
                      <span
                        key={idx}
                        className={`ht-tslot${covered ? ' is-covered' : ''}${idx === level ? ' is-now' : ''}${
                          tr === 'liber' ? ' is-round' : ''
                        }`}
                        style={
                          priv ? { background: priv.fill, color: priv.text, borderColor: priv.stroke } : undefined
                        }
                      >
                        {covered && (
                          <img
                            src={(tr === 'liber' ? HANSA_ASSETS.discs : HANSA_ASSETS.cubes)[player.colorId]}
                            alt="locked"
                          />
                        )}
                        <b>{label}</b>
                      </span>
                    );
                  })}
                </div>
                <p>{meta.summary}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
