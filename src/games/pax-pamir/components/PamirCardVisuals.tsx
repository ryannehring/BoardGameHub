import React from 'react';
import { Bot, ZoomIn } from 'lucide-react';
import {
  ABILITY_NAME,
  abilityText,
  COALITION_HEX,
  COALITION_NAME,
  COALITIONS,
  isCourt,
  PAMIR_ASSETS,
  prizeOf,
  REGION_NAME,
  REGIONS,
  SUIT_HEX,
  SUIT_NAME,
} from '../data';
import { purchaseBlocker, purchaseCost, rulerOf, stars, tribesIn } from '../engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from '../paxPamirCutoutAssets';
import type { Card, Coalition, CourtCard, PamirState, RegionId, Suit } from '../types';
import { ACT_NAME, coalitionInk, IMPACT_LABEL, ribbonOf, seatCylinderSrc, SUIT_SYMBOL } from '../viewHelpers';

export function InspectCardButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="pp-zoom-btn"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <ZoomIn size={12} />
    </button>
  );
}

export function RupeePill({ count, compact = false }: { count: number; compact?: boolean }) {
  return (
    <span className={compact ? 'pp-rupee-pill is-compact' : 'pp-rupee-pill'}>
      <img src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rupeeCoin} alt="" className="pp-rupee-img" />
      <span>{count}</span>
    </span>
  );
}

export function CourtCardVisual({
  card,
  favored,
  used,
  playerNames,
}: {
  card: CourtCard;
  favored?: boolean;
  used?: boolean;
  playerNames?: string[];
}) {
  return (
    <div className={`pp-card-inner${favored ? ' is-favored' : ''}${used ? ' is-used' : ''}`}>
      <div className="pp-card-art-wrap">
        {card.image ? (
          <img
            src={card.image}
            alt={card.name ?? REGION_NAME[card.region]}
            className={card.num ? 'pp-card-art is-printed-face' : 'pp-card-art'}
            loading="lazy"
          />
        ) : (
          <div className="pp-card-art-fallback" />
        )}
        <span
          className="pp-suit-medallion"
          style={{ background: SUIT_HEX[card.suit] }}
          title={`${SUIT_NAME[card.suit]} · Rank ${card.rank}`}
        >
          <span className="pp-suit-glyph">{SUIT_SYMBOL[card.suit]}</span>
          <span className="pp-rank-stars">{'★'.repeat(card.rank)}</span>
        </span>
        <span className="pp-region-chip">{REGION_NAME[card.region]}</span>
        {card.spies.length > 0 ? (
          <div className="pp-spy-stack" title={`${card.spies.length} spy token(s)`}>
            {card.spies.map((spy, idx) => (
              <span key={`${spy.seat}-${idx}`} className="pp-spy-disc">
                {(playerNames?.[spy.seat] ?? `P${spy.seat + 1}`).slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div
        className="pp-card-banner"
        style={
          card.num && !card.patriot
            ? { background: '#efe3c4', color: '#2a1d0e' }
            : { background: COALITION_HEX[card.loyalty], color: coalitionInk(card.loyalty) }
        }
      >
        <span className="pp-card-name">{card.name ?? REGION_NAME[card.region]}</span>
      </div>

      <div className="pp-card-meta">
        <span className="pp-card-sub">
          <span style={{ color: SUIT_HEX[card.suit] }}>{SUIT_NAME[card.suit]}</span>
          {' · '}
          {card.num && !card.patriot ? (
            card.prize ? (
              <span>Prize: {COALITION_NAME[prizeOf(card) ?? card.loyalty]}</span>
            ) : (
              <span>{REGION_NAME[card.region]}</span>
            )
          ) : (
            <span style={{ color: card.loyalty === 'russian' ? '#8a6408' : COALITION_HEX[card.loyalty] }}>
              {COALITION_NAME[card.loyalty]}
            </span>
          )}
        </span>
        <span className="pp-tags">
          {card.actions.map((action) => (
            <span key={action} className="pp-tag is-act">{ACT_NAME[action]}</span>
          ))}
          {card.impacts.map((impact, i) => (
            <span key={`${impact}-${i}`} className="pp-tag">{IMPACT_LABEL[impact]}</span>
          ))}
          {card.patriot ? <span className="pp-tag is-patriot">Patriot</span> : null}
          {card.prize ? <span className="pp-tag is-prize">{card.num ? `${COALITION_NAME[prizeOf(card) ?? card.loyalty]} prize` : 'Prize'}</span> : null}
          {card.ability ? (
            <span className="pp-tag is-ability" title={abilityText(card)}>
              {ABILITY_NAME[card.ability]}
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}

export function MarketBody({
  card,
  rupees,
  favoredSuit,
}: {
  card: Card | null;
  rupees: number;
  favoredSuit: Suit;
}) {
  if (!card) {
    return (
      <div className="pp-empty-slot">
        <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-empty-watermark" />
        <span className="pp-empty">Open slot</span>
        {rupees > 0 ? <RupeePill count={rupees} compact /> : null}
      </div>
    );
  }
  if (card.kind === 'dominance') {
    return (
      <div className="pp-card-inner is-dominance">
        <div className="pp-card-art-wrap">
          <img src={PAMIR_ASSETS.dominance} alt="Dominance Check" className="pp-card-art" />
          <span className="pp-dom-seal">IV</span>
        </div>
        <div className="pp-card-banner is-dom-banner">
          <span className="pp-card-name">Dominance Check</span>
        </div>
        <div className="pp-card-meta">
          <span className="pp-tags">
            <span className="pp-tag is-dom">Resolves on purchase or discard</span>
          </span>
          {rupees > 0 ? (
            <div className="pp-market-rupees">
              <RupeePill count={rupees} compact />
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  if (card.kind === 'event') {
    return (
      <div className="pp-card-inner is-event">
        <div className="pp-card-art-wrap">
          {card.image ? (
            <img src={card.image} alt={card.name} className="pp-card-art" loading="lazy" />
          ) : (
            <div className="pp-card-art-fallback" />
          )}
          <span className="pp-event-chip">EVENT</span>
        </div>
        <div className="pp-card-banner is-event-banner">
          <span className="pp-card-name">{card.name}</span>
        </div>
        <div className="pp-card-meta">
          <span className="pp-event-line"><strong>Buy{card.buyTitle && card.buyTitle !== card.name ? ` · ${card.buyTitle}` : ''}:</strong> {card.buyLine}</span>
          <span className="pp-event-line is-muted"><strong>Discard{card.discardTitle ? ` · ${card.discardTitle}` : ''}:</strong> {card.discardLine}</span>
          {rupees > 0 ? (
            <div className="pp-market-rupees">
              <RupeePill count={rupees} compact />
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <>
      <CourtCardVisual card={card} favored={card.suit === favoredSuit} />
      {rupees > 0 ? (
        <div className="pp-market-rupees">
          <RupeePill count={rupees} compact />
        </div>
      ) : null}
    </>
  );
}

/** Phone-only readable summary of every region, sitting under the (necessarily small) cloth map. */
export function RegionChips({
  game,
  highlightRegions,
  selectedRegion,
  onSelectRegion,
}: {
  game: PamirState;
  highlightRegions: Set<RegionId>;
  selectedRegion: RegionId | null;
  onSelectRegion: (region: RegionId) => void;
}) {
  return (
    <div className="pp-region-chips">
      {REGIONS.map((region) => {
        const ruler = rulerOf(game, region);
        const person = ruler != null ? game.players[ruler] : undefined;
        const empty =
          COALITIONS.every((c) => game.armies[region][c] === 0) &&
          game.players.every((_, seat) => !game.tribes[region][seat]);
        return (
          <button
            key={region}
            type="button"
            className={`pp-region-chip-btn${highlightRegions.has(region) ? ' is-target' : ''}${selectedRegion === region ? ' is-selected' : ''}`}
            onClick={() => onSelectRegion(region)}
          >
            <strong>{REGION_NAME[region]}</strong>
            <span className="pp-region-chip-rule">{person ? `Ruler: ${person.name}` : 'No ruler'}</span>
            <span className="pp-region-chip-pieces">
              {COALITIONS.filter((c) => game.armies[region][c] > 0).map((c) => (
                <span key={c}>
                  <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt={`${COALITION_NAME[c]} armies`} />
                  {game.armies[region][c]}
                </span>
              ))}
              {game.players.map((p, seat) =>
                game.tribes[region][seat] ? (
                  <span key={p.id}>
                    <img src={seatCylinderSrc(seat)} alt={`${p.name} tribes`} />
                    {game.tribes[region][seat]}
                  </span>
                ) : null
              )}
              {empty ? <em>Empty</em> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Interactive 19th-Century Embroidered Silk-Linen Cloth Map of Afghanistan & Borderlands */

export function WakhanOption({
  checked,
  blocked,
  text,
  onChange,
}: {
  checked: boolean;
  blocked: boolean;
  text: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <div>
      <label className="pp-check">
        <input
          type="checkbox"
          data-testid="pp-wakhan-option"
          checked={checked && !blocked}
          disabled={blocked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <Bot size={14} /> Play with Wakhan
      </label>
      <p className="pp-fine">
        {blocked
          ? 'Wakhan only plays against one or two others.'
          : `The official automated opponent, run by her own 24-card deck. ${text}`}
      </p>
    </div>
  );
}

