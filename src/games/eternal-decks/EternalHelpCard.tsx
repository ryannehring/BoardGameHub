import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  Gem,
  Heart,
  Layers,
  ShieldCheck,
  Sparkles,
  Star,
  Waves,
  X,
} from 'lucide-react';
import {
  COLOR_HEX,
  COLOR_NAME,
  ED_ASSETS,
  ETERNAL_BY_ID,
  ETERNALS,
  FIELD_NAME,
  RECIPES,
  RULE_LINE,
  STAR_LABEL,
  STAR_ORDER,
  suitColors,
  suitLabel,
} from './data';
import type {
  Card,
  EternalId,
  EternalState,
  FieldRule,
  RowId,
} from './types';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';

export type HelpGuideTab = 'rules' | 'eternals' | 'fields';

export type HelpTarget =
  | { kind: 'eternal'; eternalId: EternalId }
  | { kind: 'field'; rule: FieldRule; rowId?: RowId }
  | { kind: 'card'; card: Card }
  | { kind: 'guide'; tab: HelpGuideTab };

export interface EternalHelpCardProps {
  target: HelpTarget;
  game: EternalState | null;
  onSelectTarget: (next: HelpTarget) => void;
  onClose: () => void;
}

const ALL_FIELD_RULES: FieldRule[] = [
  'mountain',
  'cave',
  'camp',
  'valley',
  'riverbank',
  'forest',
  'desert',
  'grassland',
  'labyrinth',
];

const FIELD_TIPS: Record<FieldRule, string> = {
  mountain: 'Start low (1–3) so teammates have room to climb up to 9. Wild Rare cards let any 2–9 follow.',
  cave: 'Start high (7–9) so teammates can descend smoothly. Wild Rare cards let any 1–8 follow.',
  camp: 'Most flexible lane — only adjacent Color and Number touch rules apply. Ideal for awkward numbers.',
  valley: 'Only 2, 4, 6, and 8 may enter. Watch adjacent colors carefully since even cards share fewer ranks.',
  riverbank: 'Only 1, 3, 5, 7, and 9 may enter. Keep 1s and 9s handy for both Riverbank and Jewel recipes.',
  forest: '3 and 5 are strictly barred here. Save 3s and 5s for other lanes, Jewels, or the River.',
  desert: 'Each card must step ±1 or ±2 from the previous number (never equal). Wilds reset the step.',
  grassland: 'Middle numbers (5, 6, 7) are forbidden — only edges (1–4 and 8–9) can be played.',
  labyrinth: 'Extremely tight! Only 3, 5, and 8 are legal. Coordinate with Communication Discs or use Rare wilds.',
};

const ROW_BONUS_TEXT: Record<RowId, string> = {
  top: 'Lap 4 Reward: Place the Camp Mark over another open lane (turning it into an open Camp!).',
  mid: 'Lap 4 Reward: Immediately restore all 3 shared Heart tokens.',
  bot: 'Lap 4 Reward: Immediately light 1 Victory Star (Bottom Lap Star).',
};

const ROW_LABEL: Record<RowId, string> = {
  top: 'Top Lane (A)',
  mid: 'Middle Lane (B)',
  bot: 'Bottom Lane (C)',
};

function eternalStatus(game: EternalState | null, id: EternalId): {
  label: string;
  tone: 'sleeping' | 'cursed' | 'sealed';
} {
  if (!game) return { label: `Row ${ETERNAL_BY_ID[id].code}`, tone: 'sleeping' };
  const rev = game.revival.find((r) => r.eternal === id);
  if (rev) {
    return rev.jewel
      ? { label: 'Sealed by Jewel ✓', tone: 'sealed' }
      : { label: 'Awakened · CURSE ACTIVE', tone: 'cursed' };
  }
  return { label: `Sleeping · ${ROW_LABEL[ETERNAL_BY_ID[id].row]}`, tone: 'sleeping' };
}

function activeCurseForCard(game: EternalState | null, card: Card): EternalId | null {
  if (!game) return null;
  for (const slot of game.revival) {
    if (slot.jewel) continue;
    const et = ETERNAL_BY_ID[slot.eternal];
    if (card.kind === 'rare' && et.curseRare) return slot.eternal;
    if (card.kind === 'number') {
      if (et.curseNumbers.includes(card.n)) return slot.eternal;
      if (et.curseSuits.includes(card.suit)) return slot.eternal;
    }
  }
  return null;
}

export const EternalHelpCard: React.FC<EternalHelpCardProps> = ({
  target,
  game,
  onSelectTarget,
  onClose,
}) => {
  const isInspectMode = target.kind !== 'guide';
  const activeTab: 'inspect' | HelpGuideTab = isInspectMode ? 'inspect' : target.tab;
  // Phones get a one-line header and short tab names so the tabs fit a single row.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();

  const activeCursesCount = useMemo(
    () => (game ? game.revival.filter((r) => !r.jewel).length : 0),
    [game]
  );

  const renderEternalDetail = (eternalId: EternalId) => {
    const et = ETERNAL_BY_ID[eternalId];
    const status = eternalStatus(game, eternalId);
    return (
      <div className="ed-help-body">
        <div className="ed-help-eternal-hero">
          <div className="ed-help-art-pair">
            <div className="ed-help-art-frame">
              <img src={ED_ASSETS.eternal(et.id)} alt={et.name} />
              <span className="ed-help-art-caption">Eternal · {et.code}</span>
            </div>
            <div className="ed-help-art-frame is-ability">
              <img src={ED_ASSETS.ability(et.id)} alt={`${et.name} Ability`} />
              <span className="ed-help-art-caption">Ability Card</span>
            </div>
          </div>

          <div className="ed-help-details-col">
            <div className="ed-help-title-row">
              <h3 className="font-display">
                {et.code} · {et.name}
              </h3>
              <span className={`ed-help-status is-${status.tone}`}>{status.label}</span>
            </div>

            <div className={`ed-help-callout ${status.tone === 'sealed' ? 'is-sealed' : 'is-curse'}`}>
              <div className="ed-help-callout-head">
                {status.tone === 'sealed' ? <ShieldCheck size={14} /> : <AlertTriangle size={14} />}
                <span>{status.tone === 'sealed' ? 'Curse Sealed by Jewel' : 'Curse While Unsealed'}</span>
              </div>
              <p>{et.curse}</p>
            </div>

            <div className="ed-help-callout is-ability">
              <div className="ed-help-callout-head">
                <Sparkles size={14} />
                <span>Eternal Ability Card ({et.ability === 'stage' ? 'Stage Card' : 'Active Power'})</span>
              </div>
              <p>{et.abilityDesc}</p>
            </div>

            <div className="ed-help-meta-line">
              <span>Wakes from: <strong>{ROW_LABEL[et.row]}</strong></span>
              <span>Shuffled into awakener&apos;s deck: <strong>8 cards</strong></span>
            </div>
          </div>
        </div>

        {/* Exact Printed 8-Card Deck Visual Composition */}
        <div className="ed-help-deck-section">
          <div className="ed-section-label">
            <span>
              <Layers size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              EXACT PRINTED 8-CARD ETERNAL DECK
            </span>
            <span className="ed-help-provenance" style={{ fontSize: 10, color: '#94a3b8' }}>Official Workshop 3490133543 Composition</span>
          </div>
          <div className="ed-help-deck-grid">
            {et.deck.map((spec, idx) => {
              const imgSrc =
                spec.kind === 'ability'
                  ? ED_ASSETS.ability(et.id)
                  : spec.kind === 'rare'
                  ? ED_ASSETS.rare
                  : ED_ASSETS.card(spec.suit!, spec.n!);
              const label =
                spec.kind === 'ability'
                  ? '★ Ability'
                  : spec.kind === 'rare'
                  ? 'Wild Rare'
                  : `${suitLabel(spec.suit!)} ${spec.n}`;
              const accent =
                spec.kind === 'ability'
                  ? '#a78bfa'
                  : spec.kind === 'rare'
                  ? '#fde047'
                  : COLOR_HEX[suitColors(spec.suit!)[0]];

              return (
                <div key={idx} className="ed-help-deck-card" style={{ borderColor: accent }}>
                  <img src={imgSrc} alt={label} draggable={false} />
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Eternal Switcher */}
        <div className="ed-help-switcher">
          <span className="ed-help-switcher-label">Browse Eternals:</span>
          <div className="ed-help-switcher-pills">
            {ETERNALS.map((item) => {
              const st = eternalStatus(game, item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ed-help-pill${item.id === et.id ? ' is-active' : ''} is-${st.tone}`}
                  onClick={() => onSelectTarget({ kind: 'eternal', eternalId: item.id })}
                >
                  {item.code} {item.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderFieldDetail = (rule: FieldRule, rowId?: RowId) => {
    const activeRow =
      rowId ??
      (game
        ? (['top', 'mid', 'bot'] as RowId[]).find((r) => game.rows[r].rule === rule)
        : undefined);
    const rowState = activeRow && game ? game.rows[activeRow] : null;

    return (
      <div className="ed-help-body">
        <div className="ed-help-field-hero">
          <div className="ed-help-field-art">
            <img src={ED_ASSETS.field(rule)} alt={FIELD_NAME[rule]} />
          </div>
          <div className="ed-help-details-col">
            <div className="ed-help-title-row">
              <h3 className="font-display">{FIELD_NAME[rule]}</h3>
              {activeRow && (
                <span className="ed-help-status is-sleeping">
                  {ROW_LABEL[activeRow]} {rowState ? `· ${rowState.closed ? 'Closed' : `Lap ${rowState.lap}/4`}` : ''}
                </span>
              )}
            </div>

            <div className="ed-help-callout is-gold">
              <div className="ed-help-callout-head">
                <Compass size={14} />
                <span>Printed Field Rule</span>
              </div>
              <p>{RULE_LINE[rule]}</p>
            </div>

            <div className="ed-help-callout is-ability">
              <div className="ed-help-callout-head">
                <Sparkles size={14} />
                <span>Tactical Tip &amp; Touch Rules</span>
              </div>
              <p>
                {FIELD_TIPS[rule]} Adjacent cards in any lane can never share the same <strong>Color</strong> or{' '}
                <strong>Number</strong>.
              </p>
            </div>

            {activeRow && (
              <div className="ed-help-callout is-sealed">
                <div className="ed-help-callout-head">
                  <Star size={14} />
                  <span>{ROW_LABEL[activeRow]} Progression</span>
                </div>
                <p>
                  Laps 1–3: Filling all 4 slots awakens a sleeping Eternal from this lane.{' '}
                  {ROW_BONUS_TEXT[activeRow]}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Quick Field Switcher */}
        <div className="ed-help-switcher">
          <span className="ed-help-switcher-label">Browse Field Cards:</span>
          <div className="ed-help-switcher-pills">
            {ALL_FIELD_RULES.map((f) => (
              <button
                key={f}
                type="button"
                className={`ed-help-pill${f === rule ? ' is-active' : ''}`}
                onClick={() => onSelectTarget({ kind: 'field', rule: f })}
              >
                {FIELD_NAME[f]}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderCardDetail = (card: Card) => {
    if (card.kind === 'ability') {
      return renderEternalDetail(card.eternal);
    }

    const isRare = card.kind === 'rare';
    const [cA, cB] = card.kind === 'number' ? suitColors(card.suit) : (['yellow', 'yellow'] as const);
    const isDual = card.kind === 'number' && cA !== cB;
    const cursedBy = activeCurseForCard(game, card);
    const imgSrc = isRare ? ED_ASSETS.rare : ED_ASSETS.card(card.suit, card.n);
    const originEternal = card.kind === 'number' && card.from ? ETERNAL_BY_ID[card.from] : null;

    return (
      <div className="ed-help-body">
        <div className="ed-help-field-hero">
          <div className="ed-help-field-art">
            <img src={imgSrc} alt={isRare ? 'Wild Rare Card' : `${suitLabel(card.suit)} ${card.n}`} />
          </div>
          <div className="ed-help-details-col">
            <div className="ed-help-title-row">
              <h3 className="font-display">
                {isRare ? 'Wild Rare Card' : `${suitLabel(card.suit)} ${card.n}`}
              </h3>
              {cursedBy ? (
                <span className="ed-help-status is-cursed">Blocked by {ETERNAL_BY_ID[cursedBy].name}</span>
              ) : (
                <span className="ed-help-status is-sealed">Unrestricted by Curses</span>
              )}
            </div>

            {isRare ? (
              <div className="ed-help-callout is-gold">
                <div className="ed-help-callout-head">
                  <Sparkles size={14} />
                  <span>Wild Color &amp; Wild Number</span>
                </div>
                <p>
                  May be played on any open Field Lane (unless the Witch&apos;s curse is active), ignores Field rules &amp;
                  touch rules, and acts as any color or number in Jewel Forge recipes! Note: after a Wild on Mountain,
                  the next card must be 2–9; on Cave, 1–8.
                </p>
              </div>
            ) : (
              <>
                <div className="ed-help-callout is-gold">
                  <div className="ed-help-callout-head">
                    <Layers size={14} />
                    <span>{isDual ? 'Dual-Color Woodblock Card' : 'Single-Color Woodblock Card'}</span>
                  </div>
                  <p>
                    {isDual ? (
                      <>
                        Bears both <strong>{COLOR_NAME[cA]}</strong> and <strong>{COLOR_NAME[cB]}</strong>! When playing
                        to a Field Lane, you may orient either color on the left edge (touching the previous card) while
                        the opposite color faces right. Also counts as either color for Jewel Forge recipes.
                      </>
                    ) : (
                      <>
                        Color: <strong>{COLOR_NAME[cA]}</strong> · Rank: <strong>{card.n}</strong>. Cannot touch an
                        adjacent <strong>{COLOR_NAME[cA]}</strong> card or another <strong>{card.n}</strong> on a Field
                        Lane.
                      </>
                    )}
                  </p>
                </div>

                {cursedBy && (
                  <div className="ed-help-callout is-curse">
                    <div className="ed-help-callout-head">
                      <AlertTriangle size={14} />
                      <span>Active Curse: {ETERNAL_BY_ID[cursedBy].name}</span>
                    </div>
                    <p>
                      {ETERNAL_BY_ID[cursedBy].curse}. You may still play this card to the <strong>River</strong>, use it
                      in a <strong>Jewel Forge</strong> recipe, or pass it with a Heart!
                    </p>
                  </div>
                )}

                {originEternal && (
                  <div className="ed-help-meta-line">
                    <span>
                      Origin: <strong>{originEternal.name}&apos;s Deck</strong>
                    </span>
                    <button
                      type="button"
                      className="ed-btn"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => onSelectTarget({ kind: 'eternal', eternalId: originEternal.id })}
                    >
                      Inspect {originEternal.name} →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderQuickRules = () => (
    <div className="ed-help-body">
      <div className="ed-help-rules-grid">
        <div className="ed-help-rule-box">
          <div className="ed-help-callout-head" style={{ color: '#fde047' }}>
            <Star size={15} />
            <span>Victory: Light 4 of 6 Stars</span>
          </div>
          <div className="ed-help-star-list">
            {STAR_ORDER.map((sid) => {
              const earned = Boolean(game?.stars.includes(sid));
              return (
                <div key={sid} className={`ed-help-star-item${earned ? ' is-earned' : ''}`}>
                  <img src={ED_ASSETS.tokens.star} alt="" aria-hidden="true" />
                  <span>{STAR_LABEL[sid]}</span>
                  {earned && <CheckCircle2 size={14} color="#4ade80" style={{ marginLeft: 'auto', flexShrink: 0 }} />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="ed-help-rule-box">
          <div className="ed-help-callout-head" style={{ color: '#93c5fd' }}>
            <Sparkles size={15} />
            <span>On Your Turn — Choose 1 Action</span>
          </div>
          <ul className="ed-help-list">
            <li>
              <strong>Play to a Field Lane:</strong> Match the lane&apos;s Field rule, avoid active curses, and never
              match the previous card&apos;s <strong>Color</strong> or <strong>Number</strong>.
            </li>
            <li>
              <strong>Play to the River:</strong> Place any card in the River. Every <strong>5th card</strong> clears the
              River and grants a Wild Rare — but if the Rare pile is empty, the team loses!
            </li>
            <li>
              <strong>Trigger an Eternal Ability:</strong> Play an Ability Card from your hand (Stage Cards count toward
              the 3-Stage-Card Star).
            </li>
            <li>
              <strong>Forge a Jewel:</strong> Discard cards matching an open recipe into the River to seal an awakened
              Eternal&apos;s curse.
            </li>
            <li>
              <strong>Pass a Card (1 Heart):</strong> Spend 1 shared Heart token to give a card directly to a teammate.
            </li>
          </ul>
        </div>
      </div>

      <div className="ed-help-rules-footer">
        <div className="ed-help-tip-chip">
          <Waves size={14} color="#38bdf8" />
          <span>
            <strong>Awakening:</strong> Filling a lane&apos;s 4th slot wakes a sleeping Eternal — adding their 8-card
            deck to your draw pile, but activating their Curse until sealed!
          </span>
        </div>
        <div className="ed-help-tip-chip">
          <Heart size={14} color="#f87171" />
          <span>
            <strong>Table Talk:</strong> Numbers stay secret! Move your 2 <strong>Communication Discs</strong> on your
            turn to hint where you plan to play.
          </span>
        </div>
      </div>
    </div>
  );

  const renderEternalsGallery = () => (
    <div className="ed-help-body">
      <div className="ed-help-gallery-grid">
        {ETERNALS.map((et) => {
          const status = eternalStatus(game, et.id);
          return (
            <button
              key={et.id}
              type="button"
              className={`ed-help-et-card is-${status.tone}`}
              onClick={() => onSelectTarget({ kind: 'eternal', eternalId: et.id })}
            >
              <img src={ED_ASSETS.eternal(et.id)} alt={et.name} />
              <div className="ed-help-et-info">
                <div className="ed-help-et-head">
                  <strong>
                    {et.code} · {et.name}
                  </strong>
                  <span className={`ed-help-mini-badge is-${status.tone}`}>
                    {status.tone === 'sealed' ? 'Sealed ✓' : status.tone === 'cursed' ? 'CURSE' : et.row.toUpperCase()}
                  </span>
                </div>
                <div className="ed-help-et-curse">Curse: {et.curse}</div>
                <div className="ed-help-et-ability">{et.abilityDesc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderFieldsAndRecipes = () => (
    <div className="ed-help-body">
      <div className="ed-section-label" style={{ marginBottom: 8 }}>
        <span>{`OFFICIAL WOODBLOCK FIELD CARDS (${isTouch ? 'TAP' : 'CLICK'} TO INSPECT)`}</span>
      </div>
      <div className="ed-help-fields-grid">
        {ALL_FIELD_RULES.map((rule) => (
          <button
            key={rule}
            type="button"
            className="ed-help-field-mini"
            onClick={() => onSelectTarget({ kind: 'field', rule })}
          >
            <img src={ED_ASSETS.field(rule)} alt={FIELD_NAME[rule]} />
            <div>
              <strong>{FIELD_NAME[rule]}</strong>
              <span>{RULE_LINE[rule]}</span>
            </div>
          </button>
        ))}
      </div>

      <div className="ed-section-label" style={{ marginTop: 14, marginBottom: 8 }}>
        <span>
          <Gem size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
          JEWEL FORGE RECIPES {game ? `(${game.recipes.length} AVAILABLE)` : ''}
        </span>
      </div>
      <div className="ed-help-recipes-grid">
        {RECIPES.map((rec) => {
          const available = !game || game.recipes.includes(rec.id);
          return (
            <div key={rec.id} className={`ed-help-recipe-chip${available ? '' : ' is-used'}${rec.star ? ' is-star' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <strong>{rec.name}</strong>
                <span>{available ? `${rec.count} card${rec.count > 1 ? 's' : ''}` : 'Forged ✓'}</span>
              </div>
              <small>{rec.shortRule}</small>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="ed-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Eternal Decks Reference Guide"
      onClick={onClose}
    >
      <div className="ed-modal-card ed-help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ed-help-header">
          <div className="ed-help-header-title">
            <BookOpen size={17} color="#f2d48a" />
            <strong className="font-display">{isPhone ? 'Woodblock Codex' : 'Eternal Decks — Woodblock Codex'}</strong>
            {activeCursesCount > 0 && (
              <span className="ed-help-curse-pill">
                <AlertTriangle size={12} /> {activeCursesCount} Active Curse{activeCursesCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            className="ed-btn ed-modal-close"
            aria-label="Close reference modal"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="ed-help-tabs" role="tablist">
          {isInspectMode && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inspect'}
              className={`ed-help-tab${activeTab === 'inspect' ? ' is-active' : ''}`}
              onClick={() => onSelectTarget(target)}
            >
              <Sparkles size={13} />
              {target.kind === 'eternal'
                ? ETERNAL_BY_ID[target.eternalId].name
                : target.kind === 'field'
                ? FIELD_NAME[target.rule]
                : target.card.kind === 'ability'
                ? `${ETERNAL_BY_ID[target.card.eternal].name} Ability`
                : target.card.kind === 'rare'
                ? 'Wild Rare'
                : `${suitLabel(target.card.suit)} ${target.card.n}`}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rules'}
            className={`ed-help-tab${activeTab === 'rules' ? ' is-active' : ''}`}
            onClick={() => onSelectTarget({ kind: 'guide', tab: 'rules' })}
          >
            <BookOpen size={13} />
            {isPhone ? ' Rules' : ' Quick Co-op Rules'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'eternals'}
            className={`ed-help-tab${activeTab === 'eternals' ? ' is-active' : ''}`}
            onClick={() => onSelectTarget({ kind: 'guide', tab: 'eternals' })}
          >
            <Layers size={13} />
            {isPhone ? ' Eternals' : ' All 9 Eternals'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'fields'}
            className={`ed-help-tab${activeTab === 'fields' ? ' is-active' : ''}`}
            onClick={() => onSelectTarget({ kind: 'guide', tab: 'fields' })}
          >
            <Compass size={13} /> Fields &amp; Jewels
          </button>
        </div>

        {target.kind === 'eternal' && renderEternalDetail(target.eternalId)}
        {target.kind === 'field' && renderFieldDetail(target.rule, target.rowId)}
        {target.kind === 'card' && renderCardDetail(target.card)}
        {target.kind === 'guide' && target.tab === 'rules' && renderQuickRules()}
        {target.kind === 'guide' && target.tab === 'eternals' && renderEternalsGallery()}
        {target.kind === 'guide' && target.tab === 'fields' && renderFieldsAndRecipes()}
      </div>
    </div>
  );
};
