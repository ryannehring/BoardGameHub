import React, { useMemo, useState } from 'react';
import {
  FEAR_TILE_URL,
  FIRST_PLAYER_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  RIVAL_BACK_URL,
  assistantUrl,
  cardImageUrl,
  guardianUrl,
  idolUrl,
  resourceUrl,
  rivalTileUrl,
  siteTileUrl,
} from '../assets';
import {
  DISCOVER_COST,
  IDOL_SLOT_OPTIONS,
  IDOL_SLOT_POINTS,
  SITE_TILES,
  boardSide,
  rivalTile,
} from '../data/board';
import { cardDef } from '../data/cards';
import {
  availableArchaeologists,
  describeBag,
  scorePlayer,
  scoreRival,
  siteName,
} from '../engine/arnakEngine';
import { assistantDef, cardTravel, checkPayment, findPayment, guardianDef } from '../engine/core';
import type {
  ArnakAction,
  ArnakState,
  PaymentSpec,
  PlayerColor,
  PlayerState,
  Res,
  TravelIcon,
} from '../types';
import { Level0SiteArt, Meeple } from './ArnakBoard';

export const TRAVEL_GLYPH: Record<TravelIcon, string> = {
  boot: '🥾',
  car: '🚙',
  ship: '⛴️',
  plane: '✈️',
};

export const TravelChip: React.FC<{ icon: TravelIcon; dim?: boolean }> = ({ icon, dim }) => (
  <span
    className={`arnak-travel-icon ${icon}`}
    style={dim ? { opacity: 0.4 } : undefined}
    title={icon}
  >
    {TRAVEL_GLYPH[icon]}
  </span>
);

const TENT_PALETTE: Record<PlayerColor, { main: string; shade: string; light: string }> = {
  red: { main: '#cc3d26', shade: '#7d1e12', light: '#e9674c' },
  blue: { main: '#2c7fc2', shade: '#174875', light: '#58a8e8' },
  green: { main: '#3c9632', shade: '#1e541a', light: '#65be58' },
  yellow: { main: '#d4a622', shade: '#7d5d0a', light: '#f0ca54' },
};

export const ExpeditionTent: React.FC<{ color: PlayerColor; active?: boolean }> = ({
  color,
  active,
}) => {
  const p = TENT_PALETTE[color];
  return (
    <div className="arnak-tent-wrap">
      {active && <div className="arnak-tent-halo" />}
      <svg width="52" height="40" viewBox="0 0 64 48" aria-hidden="true">
        <defs>
          <linearGradient id={`tent-${color}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={p.light} />
            <stop offset="55%" stopColor={p.main} />
            <stop offset="100%" stopColor={p.shade} />
          </linearGradient>
        </defs>
        {/* Tent ridge & sides */}
        <path
          d="M6 42 L24 10 L44 10 L60 42 Z"
          fill={`url(#tent-${color})`}
          stroke="#1b1109"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Shaded front flap */}
        <path
          d="M6 42 L24 10 L36 42 Z"
          fill={p.shade}
          opacity="0.72"
          stroke="#1b1109"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Warm tent doorway */}
        <path d="M16 42 L24 22 L29 42 Z" fill="#23160d" />
        <path d="M20 42 L24 29 L27 42 Z" fill={active ? '#f8ca64' : '#573a1d'} opacity="0.82" />
        {/* Guy ropes & pole tip */}
        <line x1="24" y1="7" x2="24" y2="12" stroke="#f0d39c" strokeWidth="2" />
        <line x1="44" y1="7" x2="44" y2="12" stroke="#f0d39c" strokeWidth="2" />
        <line x1="24" y1="10" x2="44" y2="10" stroke="#ffe5a8" strokeWidth="1.8" />
      </svg>
    </div>
  );
};

// ---------------------------------------------------------------- Steam Left Player HUD Card

export const PlayerHudCard: React.FC<{
  state: ArnakState;
  player: PlayerState;
  playerIdx: number;
  isActive: boolean;
  isViewing: boolean;
  expanded: boolean;
  interactive: boolean;
  onSelect: () => void;
  onAction: (a: ArnakAction) => void;
  onHover: (img: string | null, caption?: string) => void;
}> = ({
  state,
  player,
  playerIdx,
  isActive,
  isViewing,
  expanded,
  interactive,
  onSelect,
  onAction,
  onHover,
}) => {
  const [idolMenu, setIdolMenu] = useState(false);
  const [assistantMenu, setAssistantMenu] = useState<number | null>(null);
  const sc = scorePlayer(player, state);
  const archAvail = availableArchaeologists(state, playerIdx);
  const nextIdolSlot = player.idolSlots.findIndex((u) => !u);
  const canPlaceIdol = interactive && player.idols > 0 && nextIdolSlot >= 0 && !state.pending;

  const resKeys: Res[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];

  return (
    <div
      className={`arnak-phud ${isActive ? 'active' : ''} ${isViewing ? 'viewing' : ''}`}
      onClick={onSelect}
    >
      {/* Floating top row: Tent + Mini Assistants + Hand & Archaeologist counters */}
      <div className="arnak-phud-top">
        <ExpeditionTent color={player.color} active={isActive} />

        <div className="arnak-phud-assistants">
          {player.assistants.map((a, slot) => {
            const def = assistantDef(a.id);
            const side = a.gold ? def.gold : def.silver;
            const usable =
              interactive &&
              !a.exhausted &&
              (!state.pending || side.options.some((o) => o.every((e) => e.k === 'travel'))) &&
              (side.free || !state.turn.mainDone);
            return (
              <div
                key={slot}
                className={`arnak-mini-asst ${usable ? 'usable' : ''} ${
                  a.exhausted ? 'exhausted' : ''
                } ${a.gold ? 'gold' : ''}`}
                onMouseEnter={() =>
                  onHover(
                    assistantUrl(a.id, a.gold),
                    `${def.name} (${a.gold ? 'Gold' : 'Silver'}): ${side.labels.join(' / ')}${
                      a.exhausted ? ' — exhausted' : ''
                    }`
                  )
                }
                onMouseLeave={() => onHover(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!usable) return;
                  if (side.options.length === 1) {
                    onAction({ t: 'assistant', index: slot });
                  } else {
                    setAssistantMenu(assistantMenu === slot ? null : slot);
                  }
                }}
                title={`${def.name}: ${side.labels.join(' / ')}`}
              >
                <img src={assistantUrl(a.id, a.gold)} alt={def.name} draggable={false} />
              </div>
            );
          })}
        </div>

        <div className="arnak-phud-counters">
          <div
            className="arnak-hand-badge"
            title={`${player.hand.length} ${player.hand.length === 1 ? 'card' : 'cards'} in hand`}
          >
            {player.hand.length}
          </div>
          <div
            className="arnak-arch-badge"
            title={`${archAvail} of 2 archaeologists available`}
          >
            <Meeple color={PLAYER_COLOR_HEX[player.color]} size={24} />
            <span>{archAvail}</span>
          </div>
        </div>
      </div>

      {/* Assistant multi-option popover */}
      {assistantMenu !== null && player.assistants[assistantMenu] && (
        <div
          className="arnak-parchment"
          style={{
            position: 'absolute',
            left: '100%',
            top: 0,
            marginLeft: 8,
            padding: 8,
            zIndex: 50,
            minWidth: 165,
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ fontSize: 11.5, fontWeight: 800 }}>
            {assistantDef(player.assistants[assistantMenu].id).name}
          </div>
          {(player.assistants[assistantMenu].gold
            ? assistantDef(player.assistants[assistantMenu].id).gold
            : assistantDef(player.assistants[assistantMenu].id).silver
          ).labels.map((lbl, oi) => (
            <button
              key={oi}
              type="button"
              className="arnak-btn small primary"
              onClick={() => {
                const idx = assistantMenu;
                setAssistantMenu(null);
                onAction({ t: 'assistant', index: idx, option: oi });
              }}
            >
              {lbl}
            </button>
          ))}
          <button
            type="button"
            className="arnak-btn small ghost"
            style={{ color: '#3b2412' }}
            onClick={() => setAssistantMenu(null)}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Colored Faction Banner Strip */}
      <div className={`arnak-phud-banner c-${player.color}`}>
        <div className="arnak-phud-name">
          {playerIdx === state.startPlayer && !state.rival && (
            <img
              src={FIRST_PLAYER_URL}
              alt="Start"
              title="Starting player this round"
              style={{ width: 13, height: 13 }}
            />
          )}
          <span>{player.name}</span>
          {player.passed && <span className="arnak-phud-passed">PASS</span>}
        </div>
        <span className="arnak-phud-vp" title="Current score">
          {sc.total} VP
        </span>
      </div>

      {/* Recessed 6-slot Resource Bar */}
      <div className="arnak-phud-resbar">
        {resKeys.map((k) => (
          <div
            key={k}
            className={`arnak-res-slot ${player.res[k] === 0 ? 'zero' : ''}`}
            title={`${k}: ${player.res[k]}`}
          >
            <img src={resourceUrl(k)} alt={k} />
            <span>{player.res[k]}</span>
          </div>
        ))}
        <div
          className={`arnak-res-slot ${player.idols === 0 ? 'zero' : ''}`}
          title={`Idols in supply crates: ${player.idols}`}
        >
          <img src={IDOL_BACK_URL} alt="Idols" />
          <span>{player.idols}</span>
        </div>
      </div>

      {/* Expanded Bottom-Left Camp Tray: Idol Slots + Guardian Boons + Temple Tiles */}
      {expanded && (
        <div className="arnak-camp-tray" onClick={(e) => e.stopPropagation()}>
          <div className="arnak-idol-slots">
            {player.idolSlots.map((used, i) => {
              const playable = !used && canPlaceIdol && i === nextIdolSlot;
              return (
                <button
                  key={i}
                  type="button"
                  className={`arnak-idol-niche ${used ? 'filled' : ''} ${
                    playable ? 'playable' : ''
                  }`}
                  onClick={() => playable && setIdolMenu((v) => !v)}
                  title={
                    used
                      ? 'Idol placed here'
                      : playable
                      ? `Place an idol here for a free bonus (forfeits ${IDOL_SLOT_POINTS[i]} empty-slot VP)`
                      : `Empty idol slot (+${IDOL_SLOT_POINTS[i]} VP if left empty)`
                  }
                >
                  {used ? (
                    <img className="arnak-idol-gem" src={idolUrl('coin')} alt="Placed idol" />
                  ) : (
                    <>
                      <span style={{ fontSize: 9, opacity: 0.7 }}>⚡</span>
                      <span className="arnak-idol-niche-vp">{IDOL_SLOT_POINTS[i]}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {idolMenu && canPlaceIdol && (
            <div
              className="arnak-parchment"
              style={{
                position: 'absolute',
                left: '100%',
                bottom: 0,
                marginLeft: 10,
                padding: 10,
                zIndex: 55,
                width: 230,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 800, marginBottom: 2 }}>
                Place Idol (slot #{nextIdolSlot + 1} — {IDOL_SLOT_POINTS[nextIdolSlot]} VP if empty):
              </div>
              {IDOL_SLOT_OPTIONS.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="arnak-btn small primary"
                  onClick={() => {
                    setIdolMenu(false);
                    onAction({ t: 'idol', option: idx });
                  }}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                className="arnak-btn small ghost"
                style={{ color: '#3b2412' }}
                onClick={() => setIdolMenu(false)}
              >
                Cancel
              </button>
            </div>
          )}

          {(player.guardians.length > 0 ||
            player.templeTiles.length > 0 ||
            player.fearTiles > 0) && (
            <div className="arnak-camp-extras">
              {player.guardians.map((g, i) => {
                const def = guardianDef(g.id);
                const usable = interactive && !g.boonUsed && (!state.pending || !!def.boonTravel);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!usable}
                    aria-disabled={!usable}
                    className={`arnak-boon-chip ${usable ? 'usable' : ''} ${
                      g.boonUsed ? 'used' : ''
                    }`}
                    onMouseEnter={() =>
                      onHover(
                        guardianUrl(g.id),
                        `${def.name} (5 VP) — Boon: ${def.boonText}${
                          g.boonUsed ? ' (used)' : ' (click to use)'
                        }`
                      )
                    }
                    onMouseLeave={() => onHover(null)}
                    onClick={() => usable && onAction({ t: 'boon', index: i })}
                    title={`${def.name} boon: ${def.boonText}`}
                  >
                    <img src={guardianUrl(g.id)} alt={def.name} />
                  </button>
                );
              })}
              {player.templeTiles.map((pts, i) => (
                <span key={`tt-${i}`} className="arnak-temple-pill" title="Earned Temple Tile">
                  🏛️ {pts}
                </span>
              ))}
              {player.fearTiles > 0 && (
                <span className="arnak-temple-pill" title="Fear tiles (−2 VP each)">
                  <img src={FEAR_TILE_URL} alt="Fear" style={{ width: 13, height: 13 }} /> ×
                  {player.fearTiles}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- Solo Rival HUD Card

export const RivalHudCard: React.FC<{
  state: ArnakState;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, onHover }) => {
  const r = state.rival;
  if (!r) return null;
  const sc = scoreRival(state);
  const lastDef = r.lastAction ? rivalTile(r.lastAction) : null;

  return (
    <div className="arnak-phud" style={{ cursor: 'default' }}>
      <div className="arnak-phud-top">
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, paddingLeft: 4 }}>
          <img
            src={RIVAL_BACK_URL}
            alt="Rival stack"
            style={{ width: 28, height: 34, borderRadius: 4, border: '1px solid rgba(255,255,255,0.35)' }}
          />
          {r.lastAction && (
            <img
              src={rivalTileUrl(r.lastAction)}
              alt="Last Rival Action"
              style={{
                width: 30,
                height: 36,
                borderRadius: 4,
                border: '1.5px solid #e7c273',
                cursor: 'pointer',
              }}
              onMouseEnter={() => onHover(rivalTileUrl(r.lastAction!), lastDef?.text)}
              onMouseLeave={() => onHover(null)}
            />
          )}
        </div>
        <div className="arnak-phud-counters">
          <div className="arnak-hand-badge" title={`${r.stack.length} rival tiles left`}>
            {r.stack.length}
          </div>
        </div>
      </div>

      <div className="arnak-phud-banner c-rival">
        <div className="arnak-phud-name">
          <span>Rival (Diff {r.difficulty})</span>
        </div>
        {sc && <span className="arnak-phud-vp">{sc.total} VP</span>}
      </div>

      <div
        className="arnak-phud-resbar"
        style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', fontSize: 10.5 }}
      >
        <span>🔍 {r.glass}</span>
        <span>🃏 {r.cards.length}</span>
        <span>🗿 {r.idolsUnique.length + r.idolsDupes}</span>
        <span>🐉 {r.guardians.length}</span>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Celestial Astrolabe Rings (ss_3 & ss_4)

export const AstrolabeRingsSvg: React.FC = () => (
  <svg className="arnak-astrolabe-rings" viewBox="0 0 540 540" aria-hidden="true">
    <defs>
      <radialGradient id="astro-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255, 218, 126, 0.28)" />
        <stop offset="55%" stopColor="rgba(231, 184, 92, 0.08)" />
        <stop offset="100%" stopColor="rgba(231, 184, 92, 0)" />
      </radialGradient>
    </defs>
    <circle cx="270" cy="270" r="250" fill="url(#astro-glow)" />
    <circle cx="270" cy="270" r="236" fill="none" stroke="rgba(244, 206, 126, 0.25)" strokeWidth="1" />
    <circle cx="270" cy="270" r="198" fill="none" stroke="rgba(244, 206, 126, 0.55)" strokeWidth="1.4" />
    <circle cx="270" cy="270" r="168" fill="none" stroke="rgba(244, 206, 126, 0.35)" strokeWidth="1" strokeDasharray="6 6" />
    <polygon
      points="270,46 494,270 270,494 46,270"
      fill="none"
      stroke="rgba(244, 206, 126, 0.22)"
      strokeWidth="1"
    />
    {/* Compass diamond nodes */}
    {[0, 90, 180, 270].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 270 270)`}>
        <polygon points="270,64 276,72 270,80 264,72" fill="#ffe49e" opacity="0.85" />
      </g>
    ))}
    {[45, 135, 225, 315].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 270 270)`}>
        <circle cx="270" cy="72" r="3.5" fill="#f2ca78" opacity="0.72" />
      </g>
    ))}
  </svg>
);

// ---------------------------------------------------------------- Celestial Focus Action Overlay (ss_3 & ss_4)

export type FocusTarget =
  | { kind: 'handCard'; uid: string }
  | { kind: 'marketCard'; slot: number }
  | { kind: 'site'; site: number };

export const FocusActionOverlay: React.FC<{
  state: ArnakState;
  player: PlayerState;
  playerIdx: number;
  canAct: boolean;
  target: FocusTarget;
  canPlayErr: string | null;
  canPassAltErr: string | null;
  canBuySlot: boolean;
  onPlayCard: (uid: string, alt?: boolean) => void;
  onBuySlot: (slot: number) => void;
  onDigSite: (site: number, space: number) => void;
  onDiscoverSite: (site: number) => void;
  onOvercomeGuardian: (site: number) => void;
  canDigSpaces: number[];
  canDiscover: boolean;
  canOvercome: boolean;
  onClose: () => void;
}> = ({
  state,
  player,
  canAct,
  target,
  canPlayErr,
  canPassAltErr,
  canBuySlot,
  onPlayCard,
  onBuySlot,
  onDigSite,
  onDiscoverSite,
  onOvercomeGuardian,
  canDigSpaces,
  canDiscover,
  canOvercome,
  onClose,
}) => {
  if (target.kind === 'handCard') {
    const inst = player.hand.find((c) => c.uid === target.uid);
    if (!inst) return null;
    const def = cardDef(inst.id);
    const isFear = def.kind === 'fear';
    return (
      <div className="arnak-focus-backdrop" onClick={onClose}>
        <div className="arnak-focus-stage" onClick={(e) => e.stopPropagation()}>
          <AstrolabeRingsSvg />
          <div className="arnak-focus-center-row">
            <div className="arnak-focus-left-badges">
              {def.travel.map((ic, i) => (
                <div key={i} className="arnak-focus-cost-orb" title={`Travel value: ${ic}`}>
                  {TRAVEL_GLYPH[ic]}
                </div>
              ))}
              {def.kind === 'artifact' && (
                <div className="arnak-focus-cost-pill" title="Artifacts cost 1 Tablet to play from hand">
                  <img src={resourceUrl('tablet')} alt="Tablet" /> 1
                </div>
              )}
            </div>

            <div className="arnak-focus-visual card-frame">
              <img src={cardImageUrl(inst.id, player.color)} alt={def.name} />
            </div>

            <div className="arnak-focus-actions">
              {!isFear && canAct && !state.pending && (
                <button
                  type="button"
                  className="arnak-btn primary arnak-focus-cta"
                  disabled={Boolean(canPlayErr)}
                  onClick={() => {
                    onClose();
                    onPlayCard(inst.uid, false);
                  }}
                >
                  {def.free ? '⚡ Play Free Action' : 'Play This Card'}
                </button>
              )}
              {def.passAlt && canAct && !state.pending && (
                <button
                  type="button"
                  className="arnak-btn emerald arnak-focus-cta"
                  disabled={Boolean(canPassAltErr)}
                  onClick={() => {
                    onClose();
                    onPlayCard(inst.uid, true);
                  }}
                >
                  Pass &amp; Gain Bonus
                </button>
              )}
              {canPlayErr && !isFear && (
                <div style={{ fontSize: 12, color: '#f9b49b', maxWidth: 200 }}>{canPlayErr}</div>
              )}
              <button type="button" className="arnak-btn ghost" onClick={onClose}>
                Close
              </button>
            </div>
          </div>

          <div className="arnak-focus-tooltips">
            <div className="arnak-torn-strip arnak-focus-tooltip-card">
              <strong>{def.name}</strong>
              {isFear
                ? 'Fear cards have no effect when played, and cost −1 VP at game end. Spend Fear for 🥾 Boot travel or Exile it!'
                : def.text}
            </div>
            {def.points !== 0 && (
              <div className="arnak-torn-strip arnak-focus-tooltip-card" style={{ maxWidth: 200 }}>
                <strong>Victory Points</strong>
                Worth {def.points > 0 ? `+${def.points}` : def.points} VP at game end.
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (target.kind === 'marketCard') {
    const id = state.board.cardRow[target.slot];
    if (!id) return null;
    const def = cardDef(id);
    const isArt = def.kind === 'artifact';
    return (
      <div className="arnak-focus-backdrop" onClick={onClose}>
        <div className="arnak-focus-stage" onClick={(e) => e.stopPropagation()}>
          <AstrolabeRingsSvg />
          <div className="arnak-focus-center-row">
            <div className="arnak-focus-left-badges">
              <div className="arnak-focus-cost-pill" title="Purchase cost">
                <img src={resourceUrl(isArt ? 'compass' : 'coin')} alt="Cost" />
                <span>{def.cost}</span>
              </div>
              {def.travel.map((ic, i) => (
                <div key={i} className="arnak-focus-cost-orb" title={`Travel icon: ${ic}`}>
                  {TRAVEL_GLYPH[ic]}
                </div>
              ))}
            </div>

            <div className="arnak-focus-visual card-frame">
              <img src={cardImageUrl(id)} alt={def.name} />
            </div>

            <div className="arnak-focus-actions">
              {canAct && (
                <button
                  type="button"
                  className="arnak-btn primary arnak-focus-cta"
                  disabled={!canBuySlot}
                  onClick={() => {
                    onClose();
                    onBuySlot(target.slot);
                  }}
                >
                  Buy {isArt ? 'Artifact' : 'Item'}
                </button>
              )}
              <button type="button" className="arnak-btn ghost" onClick={onClose}>
                Close
              </button>
            </div>
          </div>

          <div className="arnak-focus-tooltips">
            <div className="arnak-torn-strip arnak-focus-tooltip-card">
              <strong>{def.name}</strong>
              {def.text}
            </div>
            <div className="arnak-torn-strip arnak-focus-tooltip-card">
              <strong>{isArt ? 'Artifact Delivery' : 'Item Delivery'}</strong>
              {isArt
                ? 'Enters your play area immediately and lets you trigger its effect once for free!'
                : 'Placed at the bottom of your draw deck so you draw it in the next round.'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Site inspection & action overlay (ss_4!)
  const site = state.board.sites[target.site];
  const slotDef = boardSide(state).sites[site.index];
  const discovered = site.level === 0 || site.tile !== null;
  const tileDef = site.tile ? SITE_TILES.find((t) => t.id === site.tile) ?? null : null;
  const gDef = site.guardian ? guardianDef(site.guardian) : null;

  return (
    <div className="arnak-focus-backdrop" onClick={onClose}>
      <div className="arnak-focus-stage" onClick={(e) => e.stopPropagation()}>
        <AstrolabeRingsSvg />
        <div className="arnak-focus-center-row">
          <div className="arnak-focus-left-badges">
            {slotDef.spaces[0].map((ic, i) => (
              <div key={i} className="arnak-focus-cost-orb" title={`Travel cost: ${ic}`}>
                {TRAVEL_GLYPH[ic]}
              </div>
            ))}
            {!discovered && (
              <div className="arnak-focus-cost-pill">
                <img src={resourceUrl('compass')} alt="Compass" />
                <span>{DISCOVER_COST[site.level as 1 | 2]}</span>
              </div>
            )}
          </div>

          <div className="arnak-focus-visual site-frame">
            {site.level === 0 ? (
              <Level0SiteArt index={site.index} />
            ) : site.tile ? (
              <img src={siteTileUrl(site.tile)} alt={siteName(site)} />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 14,
                  background: 'radial-gradient(circle at 50% 40%, #3d2a18, #19110a)',
                  padding: 18,
                }}
              >
                <div style={{ display: 'flex', gap: 10 }}>
                  {site.idols[0] && (
                    <img
                      src={idolUrl(site.idols[0])}
                      alt="Idol"
                      style={{ width: 68, height: 68, objectFit: 'contain' }}
                    />
                  )}
                  {site.idols.length > 1 && (
                    <img
                      src={IDOL_BACK_URL}
                      alt="Hidden idol"
                      style={{ width: 68, height: 68, objectFit: 'contain' }}
                    />
                  )}
                </div>
                <div
                  className="arnak-title"
                  style={{ fontSize: 18, color: '#ffe6a8', textAlign: 'center' }}
                >
                  Unexplored Level {site.level} Site
                </div>
              </div>
            )}
          </div>

          <div className="arnak-focus-actions">
            {!discovered && canDiscover && (
              <button
                type="button"
                className="arnak-btn primary arnak-focus-cta with-meeple"
                onClick={() => {
                  onClose();
                  onDiscoverSite(site.index);
                }}
              >
                <span className="arnak-cta-meeple">
                  <Meeple color={PLAYER_COLOR_HEX[player.color]} size={32} />
                </span>
                Discover This Site
              </button>
            )}
            {discovered &&
              canDigSpaces.map((spIdx) => (
                <button
                  key={spIdx}
                  type="button"
                  className="arnak-btn primary arnak-focus-cta with-meeple"
                  onClick={() => {
                    onClose();
                    onDigSite(site.index, spIdx);
                  }}
                >
                  <span className="arnak-cta-meeple">
                    <Meeple color={PLAYER_COLOR_HEX[player.color]} size={32} />
                  </span>
                  Dig at This Site{' '}
                  {slotDef.spaces.length > 1 ? `(${slotDef.spaces[spIdx].map((ic) => TRAVEL_GLYPH[ic]).join('')})` : ''}
                </button>
              ))}
            {gDef && canOvercome && (
              <button
                type="button"
                className="arnak-btn emerald arnak-focus-cta"
                onClick={() => {
                  onClose();
                  onOvercomeGuardian(site.index);
                }}
              >
                Overcome {gDef.name}
              </button>
            )}
            <button type="button" className="arnak-btn ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="arnak-focus-tooltips">
          <div className="arnak-torn-strip arnak-focus-tooltip-card">
            <strong>{siteName(site)}</strong>
            {!discovered
              ? `Pay ${DISCOVER_COST[site.level as 1 | 2]} Compasses + travel to claim ${site.idols.length} Idol(s), reveal a Level-${site.level} Site, and awaken a Guardian.`
              : tileDef
              ? tileDef.text
              : 'Send an archaeologist to gather these camp supplies.'}
          </div>
          {gDef && (
            <div className="arnak-torn-strip arnak-focus-tooltip-card">
              <strong>Guarded by {gDef.name} (5 VP)</strong>
              Defeat cost: {[describeBag(gDef.cost), gDef.travel.map((i) => TRAVEL_GLYPH[i]).join(' '), gDef.useUp ? 'Use up 1 card' : '']
                .filter(Boolean)
                .join(' + ')}
              . Boon: {gDef.boonText}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Travel Payment Focus Overlay (ss_4)

export interface PayRequest {
  title: string;
  subtitle?: string;
  siteIndex?: number;
  guardianId?: string;
  cost: TravelIcon[];
  discount: TravelIcon[];
  coinsReserved?: number;
  needsUseUp?: boolean;
  extraNote?: string;
  /** What the action gives. Printed on phones, where the site art is too small to read. */
  reward?: string;
  ctaLabel?: string;
}

export const PaymentModal: React.FC<{
  state: ArnakState;
  player: PlayerState;
  req: PayRequest;
  onConfirm: (pay: PaymentSpec) => void;
  onCancel: () => void;
  onAction: (a: ArnakAction) => void;
  phone?: boolean;
}> = ({ state, player, req, onConfirm, onCancel, onAction, phone }) => {
  const suggestion = useMemo(
    () => findPayment(state, player, req.cost, req.discount, req.coinsReserved ?? 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [cards, setCards] = useState<string[]>(suggestion?.cards ?? []);
  const [planes, setPlanes] = useState<number>(suggestion?.coinPlanes ?? 0);
  const [pool, setPool] = useState<number[]>(suggestion?.pool ?? []);
  const [useUp, setUseUp] = useState<string | null>(null);
  const validPool = pool.filter((i) => i < state.turn.pool.length);
  const pay: PaymentSpec = {
    cards,
    coinPlanes: planes,
    pool: validPool,
    useUp: useUp ?? undefined,
  };
  const check = checkPayment(state, player, pay, req.cost, req.discount, req.coinsReserved ?? 0);
  const useUpOk = !req.needsUseUp || (useUp && !cards.includes(useUp));
  const toggle = (uid: string) =>
    setCards((c) => (c.includes(uid) ? c.filter((x) => x !== uid) : [...c, uid]));
  const travelBoons = player.guardians
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => !g.boonUsed && guardianDef(g.id).boonTravel);
  const travelAssistants = player.assistants
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => !a.exhausted)
    .flatMap(({ a, i }) => {
      const side = a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver;
      return side.options
        .map((o, oi) => ({ o, oi }))
        .filter(({ o }) => side.free && o.every((e) => e.k === 'travel'))
        .map(({ oi }) => ({ i, oi, label: `${assistantDef(a.id).name}: ${side.labels[oi]}` }));
    });

  const siteObj = req.siteIndex != null ? state.board.sites[req.siteIndex] : null;

  return (
    <div
      className={`arnak-focus-backdrop${phone ? ' is-payment' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={req.title}
      onClick={onCancel}
    >
      <div className="arnak-focus-stage" onClick={(e) => e.stopPropagation()}>
        <AstrolabeRingsSvg />

        {/* Centered Focal Artwork + Travel Cost Orbs + Primary Bronze CTA (ss_4!) */}
        <div className="arnak-focus-center-row">
          <div className="arnak-focus-left-badges">
            {req.cost.map((c, i) => (
              <div key={i} className="arnak-focus-cost-orb" title={`Travel needed: ${c}`}>
                {TRAVEL_GLYPH[c]}
              </div>
            ))}
            {req.extraNote && <div className="arnak-focus-cost-pill">{req.extraNote}</div>}
          </div>

          {req.guardianId ? (
            <div className="arnak-focus-visual guardian-frame" style={{ width: 210 }}>
              <img src={guardianUrl(req.guardianId)} alt={req.title} />
            </div>
          ) : siteObj ? (
            <div className="arnak-focus-visual site-frame" style={{ width: 210 }}>
              {siteObj.level === 0 ? (
                <Level0SiteArt index={siteObj.index} />
              ) : siteObj.tile ? (
                <img src={siteTileUrl(siteObj.tile)} alt={req.title} />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    background: 'radial-gradient(circle at 50% 40%, #3d2a18, #19110a)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6 }}>
                    {siteObj.idols[0] && (
                      <img src={idolUrl(siteObj.idols[0])} alt="Idol" style={{ width: 56, height: 56 }} />
                    )}
                    {siteObj.idols.length > 1 && (
                      <img src={IDOL_BACK_URL} alt="Hidden" style={{ width: 56, height: 56 }} />
                    )}
                  </div>
                  <span className="arnak-title" style={{ fontSize: 15, color: '#ffe6a8' }}>
                    Level {siteObj.level} Site
                  </span>
                </div>
              )}
            </div>
          ) : null}

          <div className="arnak-focus-actions">
            <button
              type="button"
              className="arnak-btn primary arnak-focus-cta with-meeple"
              disabled={!check.ok || !useUpOk}
              onClick={() => onConfirm(pay)}
            >
              <span className="arnak-cta-meeple">
                <Meeple color={PLAYER_COLOR_HEX[player.color]} size={32} />
              </span>
              {req.ctaLabel || req.title}
            </button>
            <button type="button" className="arnak-btn ghost" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>

        {/* Sleek Dark Leather Travel Payment Selector */}
        <div className="arnak-focus-pay-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong className="arnak-title" style={{ color: '#ffe6a8', fontSize: 15 }}>
                {req.title}
              </strong>
              {req.subtitle && (
                <div style={{ fontSize: 12, color: 'rgba(244, 232, 206, 0.8)' }}>{req.subtitle}</div>
              )}
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: check.ok && useUpOk ? '#86efac' : '#fca5a5',
              }}
            >
              {check.ok ? (useUpOk ? '✓ Payment ready' : 'Choose a card to use up') : check.error}
            </span>
          </div>

          {phone && req.reward && <div className="arnak-ph-reward">{req.reward}</div>}

          {player.allPlanes && (
            <div style={{ fontSize: 12, color: '#93c5fd', fontWeight: 700 }}>
              Guardian's Ocarina active: all your travel icons count as ✈️ Planes this round.
            </div>
          )}

          {req.cost.length > 0 && (
            <>
              <div>
                <div className="arnak-field-label" style={{ marginBottom: 4 }}>
                  Select Hand Cards for Travel Value
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                  {player.hand.map((c) => (
                    <div
                      key={c.uid}
                      className={`arnak-pay-card ${cards.includes(c.uid) ? 'on' : ''}`}
                      onClick={() => toggle(c.uid)}
                      title={cardDef(c.id).name}
                    >
                      <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                      {phone && (
                        <span className="arnak-ph-paychip">
                          {cardTravel(player, c.id)
                            .map((ic) => TRAVEL_GLYPH[ic])
                            .join('')}
                        </span>
                      )}
                    </div>
                  ))}
                  {player.hand.length === 0 && (
                    <em style={{ fontSize: 12.5, opacity: 0.7 }}>Your hand is empty.</em>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f3dfb8' }}>
                    Hire ✈️ Planes (2 Coins):
                  </span>
                  <button
                    type="button"
                    className="arnak-btn small ghost"
                    onClick={() => setPlanes((n) => Math.max(0, n - 1))}
                  >
                    −
                  </button>
                  <span style={{ fontWeight: 800, minWidth: 18, textAlign: 'center', color: '#ffe8a3' }}>
                    {planes}
                  </span>
                  <button
                    type="button"
                    className="arnak-btn small ghost"
                    onClick={() => setPlanes((n) => n + 1)}
                    disabled={(planes + 1) * 2 > player.res.coin - (req.coinsReserved ?? 0)}
                  >
                    +
                  </button>
                </div>

                {state.turn.pool.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#f3dfb8' }}>
                  Turn Travel:
                </span>
                {state.turn.pool.map((icon, i) => (
                  <span
                    key={i}
                    className="arnak-pay-pool"
                    onClick={() =>
                      setPool((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
                    }
                    style={{
                      cursor: 'pointer',
                      outline: pool.includes(i) ? '2.5px solid #ffe066' : 'none',
                      borderRadius: '50%',
                    }}
                  >
                    <TravelChip icon={icon} />
                  </span>
                ))}
              </div>
            )}

            {(travelBoons.length > 0 || travelAssistants.length > 0) && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {travelBoons.map(({ g, i }) => (
                  <button
                    key={`b${i}`}
                    type="button"
                    className="arnak-btn small teal"
                    onClick={() => onAction({ t: 'boon', index: i })}
                  >
                    {guardianDef(g.id).name} ({guardianDef(g.id).boonTravel})
                  </button>
                ))}
                {travelAssistants.map((t) => (
                  <button
                    key={`a${t.i}-${t.oi}`}
                    type="button"
                    className="arnak-btn small teal"
                    onClick={() => onAction({ t: 'assistant', index: t.i, option: t.oi })}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
            </>
          )}

          {req.needsUseUp && (
            <div>
              <div className="arnak-field-label" style={{ marginBottom: 4 }}>
                Also Choose 1 Card to Use Up
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                {player.hand
                  .filter((c) => !cards.includes(c.uid))
                  .map((c) => (
                    <div
                      key={c.uid}
                      className={`arnak-pay-card ${useUp === c.uid ? 'on' : ''}`}
                      onClick={() => setUseUp(c.uid)}
                    >
                      <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export function colorHex(p: PlayerState): string {
  return PLAYER_COLOR_HEX[p.color];
}
