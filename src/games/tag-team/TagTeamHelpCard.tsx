import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Flame,
  Shield,
  Sparkles,
  Swords,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { FIGHTERS, DRAGON_MAX_SCALES } from './fighters';
import { MERLIN_TREE, TREE_BRANCH_LABEL } from './merlinTree';
import { greenKnightTempPower } from './tagTeamEngine';
import {
  FightCardDef,
  FighterDef,
  FighterRuntimeState,
  HealthTrackIcon,
} from './types';

export type TagTeamInspectTarget =
  | {
      kind: 'fighter';
      fighter: FighterDef;
      runtime?: FighterRuntimeState;
      showBearBack?: boolean;
    }
  | {
      kind: 'card';
      card: FightCardDef;
      flipped?: boolean;
    }
  | {
      kind: 'guide';
      initialTab?: 'rules' | 'icons';
    };

interface TagTeamHelpCardProps {
  target: TagTeamInspectTarget | null;
  onSelectTarget: (next: TagTeamInspectTarget | null) => void;
  onClose: () => void;
}

const HEALTH_ICON_META: Record<HealthTrackIcon, { badge: string; label: string }> = {
  power_1: {
    badge: '+1 PWR',
    label: 'Gain 1 Power Cube whenever HP crosses or lands on this space.',
  },
  flip_serpent: {
    badge: 'SERPENT',
    label: 'Flip Mephisto’s Serpent between White & Black.',
  },
  unleash_scheme: {
    badge: 'SCHEME',
    label: 'Unleash Milady’s next face-down planted Scheme.',
  },
  stop: {
    badge: '✋ STOP',
    label: 'Immediately halts any further HP loss or Healing this turn.',
  },
};

const CARD_TAG_LABELS: Record<FightCardDef['tags'][number], { label: string; color: string }> = {
  attack: { label: 'Attack', color: '#fb7185' },
  block: { label: 'Block', color: '#38bdf8' },
  heal: { label: 'Heal', color: '#4ade80' },
  power: { label: 'Power', color: '#c084fc' },
  direct: { label: 'Direct DMG', color: '#fb923c' },
  cancel: { label: 'Cancel', color: '#f43f5e' },
  special: { label: 'Special', color: '#facc15' },
};

const ICON_LEGEND_ITEMS = [
  {
    title: '⚔️ Attack vs. 🛡️ Block',
    body: 'Attacks deal damage equal to your Fighter’s Power at the START of the turn. Blocks negate ALL opposing Attacks—but never stop Direct Damage.',
  },
  {
    title: '💥 Direct Damage',
    body: 'Bypasses Blocks and Golem Shield tokens. Still obeys STOP spaces on Health Tracks.',
  },
  {
    title: '🟣 Power Cubes',
    body: 'Sets your Fighter’s Attack damage (no upper cap!). Power gained or lost during a turn takes effect starting NEXT turn.',
  },
  {
    title: '✋ STOP Spaces',
    body: 'Wild Bunch (4, 3, 2, 1 HP) & Milady (1 HP). Reaching a STOP immediately halts remaining damage or healing that turn.',
  },
  {
    title: '🔥 Aflame! (Shango)',
    body: 'Exclusive tokens placed on opponents. Reaching 5 Aflame! tokens on any opposing Fighter causes an instant KO!',
  },
  {
    title: '🛡️ Golem Token & ⭐ Sheriff',
    body: 'Golem’s Presence token blocks the next incoming Attack once. Wild Bunch’s Sheriff token empowers partner synergies.',
  },
  {
    title: '🌀 Concentration & 🗡️ Schemes',
    body: 'Wong Fei-Hung places Concentration tokens to amplify strikes. Milady plants face-down Schemes and unleashes them for surprise swings.',
  },
  {
    title: '🐾 Rage / ⛵ Ships / ✨ Voice / 👻 Sprites',
    body: 'Bödvar transforms into Berserker Bear at 8 Rage. Ching Shih escalates at 8 & 20 Ships. Joan cycles Divine Voice (0–3). Fey Folk fight as 3 Sprites (3/4/5 HP).',
  },
  {
    title: '↩️ Deflect (Arthur’s Legacy)',
    body: 'A Block that sends the Attack back onto the opposing Active Fighter, who loses the HP. A Deflected Attack is not Successful. It never redirects Direct Damage; a Deflect met by a Deflect is simply Blocked.',
  },
  {
    title: '➕ Temporary Power & SELF (Arthur’s Legacy)',
    body: 'Temporary Power is added to the Fighter’s Power when they Attack, without adding cubes; it cannot be Transferred or duplicated. SELF Direct Damage hits the Fighter who played the card. An Unblockable Attack ignores Blocks and Deflects.',
  },
  {
    title: '🗡️ Broken Blade · 🐉 Scales · 🎭 Mask · 🐦 Crow · 🌳 Trees',
    body: 'Excalibur Breaks instead of being KO’d. The Dragon’s Scales soak 1 Attack HP each. The Greenwood Mask lowers the Green Knight’s Max HP. Morgan sees her Opponent’s Build! pick before drawing. Merlin moves Special markers on his Tree board.',
  },
];

export const TagTeamHelpCard: React.FC<TagTeamHelpCardProps> = ({
  target,
  onSelectTarget,
  onClose,
}) => {
  const [guideTab, setGuideTab] = useState<'rules' | 'icons'>('rules');
  const [fighterTab, setFighterTab] = useState<'overview' | 'legend'>('overview');
  // Touch pointers have no hover tooltips and no keyboard: spell those hints out instead.
  const isTouch = useIsTouch();
  // Phones show the Fighter Board as a thumbnail beside the facts; a tap blows it up to full width.
  const isPhone = useIsPhone();
  const [boardZoomed, setBoardZoomed] = useState(false);
  const inspectedFighterId = target?.kind === 'fighter' ? target.fighter.id : null;

  useEffect(() => {
    if (target?.kind === 'guide') {
      setGuideTab(target.initialTab ?? 'rules');
    } else if (target?.kind === 'fighter') {
      setFighterTab('overview');
    }
  }, [target]);

  useEffect(() => {
    setBoardZoomed(false);
  }, [inspectedFighterId]);

  if (!target) return null;

  // === MODE 1: CARD INSPECTOR ===
  if (target.kind === 'card') {
    const { card, flipped } = target;
    const fighter = FIGHTERS[card.fighterId];

    return (
      <div
        className="tt-modal-backdrop"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={`${fighter.name} — ${card.name}`}
      >
        <div
          className="tt-inspector-modal is-card"
          style={{ '--tt-modal-accent': fighter.color, maxWidth: 720 } as React.CSSProperties}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tt-inspector-layout">
            <div className="tt-inspector-art-col">
              <div className="tt-inspector-art-frame">
                <img
                  src={card.imageUrl}
                  alt={`${fighter.name} - ${card.name}`}
                  style={{ transform: flipped ? 'rotate(180deg)' : undefined }}
                />
              </div>
            </div>

            <div className="tt-inspector-body">
              <div className="tt-inspector-head">
                <div>
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 800,
                      color: fighter.color,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                    }}
                  >
                    {fighter.name} • {card.copies}× in Deck
                    {card.isStartingCard ? ' • Starting Card' : ''}
                  </div>
                  <h2 className="font-display" style={{ margin: '4px 0 0', fontSize: 24, color: '#fff' }}>
                    {card.name}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onClose}
                  aria-label="Close inspector"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="tt-stat-chips">
                {card.tags.map((tag) => {
                  const meta = CARD_TAG_LABELS[tag];
                  return (
                    <span
                      key={tag}
                      className="tt-stat-chip"
                      style={{ color: meta.color, borderColor: `${meta.color}55` }}
                    >
                      {meta.label}
                    </span>
                  );
                })}
                {flipped && (
                  <span className="tt-stat-chip" style={{ color: '#4ade80', borderColor: '#4ade8088' }}>
                    FLIPPED SIDE ACTIVE
                  </span>
                )}
              </div>

              {flipped && card.flippedDescription && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'rgba(22, 163, 74, 0.2)',
                    border: '1px solid #4ade80',
                    color: '#bbf7d0',
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  Active Flipped Effect: {card.flippedDescription}
                </div>
              )}

              <div style={{ fontSize: 14, color: 'var(--tt-text)', lineHeight: 1.58 }}>
                {card.description}
              </div>

              {card.instantBonus && (
                <div className="tt-callout-box">
                  <Zap size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                  <strong>Instant Bonus:</strong> {card.instantBonus.label}
                </div>
              )}

              <div style={{ marginTop: 'auto', paddingTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onSelectTarget({ kind: 'fighter', fighter })}
                >
                  <Swords size={13} /> Inspect {fighter.name}’s Board &amp; Deck
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onSelectTarget({ kind: 'guide', initialTab: 'icons' })}
                >
                  <BookOpen size={13} /> Icon Legend
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === MODE 2: FIGHTER BOARD INSPECTOR ===
  if (target.kind === 'fighter') {
    const { fighter, runtime, showBearBack } = target;
    const imgSrc =
      fighter.id === 'bodvar' && showBearBack
        ? '/assets/tag-team/boards/bodvar_board-back.webp'
        : showBearBack && fighter.boardBackUrl
        ? fighter.boardBackUrl
        : fighter.boardUrl;
    // Merlin's Tree board shows the live Special markers on their spaces.
    const treeMarkers =
      fighter.id === 'merlin' && showBearBack && runtime?.treeMarkers ? runtime.treeMarkers : null;

    const healthIcons = Object.entries(fighter.healthTrackIcons).sort(
      (a, b) => Number(b[0]) - Number(a[0])
    );

    return (
      <div
        className="tt-modal-backdrop"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={`${fighter.name} Fighter Board`}
      >
        <div
          className={`tt-inspector-modal is-fighter${isPhone && boardZoomed ? ' is-board-zoomed' : ''}`}
          style={{ '--tt-modal-accent': fighter.color } as React.CSSProperties}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tt-inspector-layout">
            <div className="tt-inspector-art-col">
              <div
                className="tt-inspector-art-frame"
                onClick={isPhone ? () => setBoardZoomed((z) => !z) : undefined}
              >
                {treeMarkers ? (
                  <span className="tt-tree-art">
                    <img src={imgSrc} alt="Merlin’s Tree board" />
                    {treeMarkers.map((nid, mi) => {
                      const node = MERLIN_TREE.find((n) => n.id === nid);
                      if (!node) return null;
                      return (
                        <span
                          key={`${nid}-${mi}`}
                          className={`tt-tree-marker${mi === runtime?.treeActive ? ' is-active' : ''}`}
                          style={{ left: `${node.x}%`, top: `${node.y}%` }}
                          title={node.branch ? TREE_BRANCH_LABEL[node.branch] : 'Trunk'}
                        />
                      );
                    })}
                  </span>
                ) : (
                  <img src={imgSrc} alt={`${fighter.name} Fighter Board`} />
                )}
              </div>

              {isPhone && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm tt-board-zoom-btn"
                  aria-pressed={boardZoomed}
                  onClick={() => setBoardZoomed((z) => !z)}
                >
                  {boardZoomed ? <ZoomOut size={13} /> : <ZoomIn size={13} />}{' '}
                  {boardZoomed ? 'Shrink Board' : 'Enlarge Board'}
                </button>
              )}

              {fighter.id === 'bodvar' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onSelectTarget({
                      kind: 'fighter',
                      fighter,
                      runtime,
                      showBearBack: !showBearBack,
                    })
                  }
                >
                  <ArrowLeftRight size={13} />{' '}
                  {showBearBack ? 'Flip to Bödvar Side' : 'Flip to Berserker Bear Side'}
                </button>
              )}
              {fighter.boardBackUrl && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    onSelectTarget({
                      kind: 'fighter',
                      fighter,
                      runtime,
                      showBearBack: !showBearBack,
                    })
                  }
                >
                  <ArrowLeftRight size={13} />{' '}
                  {showBearBack ? `Show ${fighter.name}’s Fighter Board` : `Show ${fighter.boardBackName ?? 'other side'}`}
                </button>
              )}
            </div>

            <div className="tt-inspector-body">
              <div className="tt-inspector-head">
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--tt-text-muted)' }}>
                    {fighter.nickname} • {fighter.roleTags.join(' • ')} • Complexity {'★'.repeat(fighter.complexity)}
                  </div>
                  <h2
                    className="font-display"
                    style={{ margin: '3px 0 0', fontSize: 25, color: fighter.color }}
                  >
                    {fighter.id === 'bodvar' && showBearBack
                      ? 'Berserker Bear'
                      : fighter.id === 'excalibur' && (showBearBack || runtime?.isBroken)
                      ? 'The Broken Blade'
                      : fighter.name}
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onClose}
                  aria-label="Close inspector"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="tt-inspector-tabs">
                <button
                  type="button"
                  className={`tt-inspector-tab${fighterTab === 'overview' ? ' is-active' : ''}`}
                  onClick={() => setFighterTab('overview')}
                >
                  Board &amp; 10-Card Deck
                </button>
                <button
                  type="button"
                  className={`tt-inspector-tab${fighterTab === 'legend' ? ' is-active' : ''}`}
                  onClick={() => setFighterTab('legend')}
                >
                  Icon &amp; Token Legend
                </button>
              </div>

              {fighterTab === 'overview' ? (
                <>
                  <div className="tt-stat-chips">
                    <span className="tt-stat-chip" style={{ color: '#4ade80' }}>
                      {runtime
                        ? `Live HP: ${runtime.hp}/${runtime.maxHp}`
                        : fighter.id === 'the-fey-folk'
                        ? 'Sprites: 3 / 4 / 5 HP'
                        : fighter.id === 'bodvar' && showBearBack
                        ? 'Bear Max: 15 HP'
                        : `${fighter.maxHp} Max HP`}
                    </span>
                    <span className="tt-stat-chip" style={{ color: '#c084fc' }}>
                      {runtime ? `Live Power: ${runtime.power}` : `Start Power: ${fighter.startingPower}`}
                    </span>
                    {runtime?.isBroken ? (
                      <span className="tt-stat-chip" style={{ color: '#fca5a5' }}>
                        Broken: no HP gain or loss
                      </span>
                    ) : null}
                    {runtime && fighter.id === 'the-dragon' ? (
                      <span className="tt-stat-chip" style={{ color: '#fdba74' }}>
                        Scales: {runtime.scales ?? 0}/{DRAGON_MAX_SCALES}
                      </span>
                    ) : null}
                    {runtime && fighter.id === 'the-green-knight' ? (
                      <span className="tt-stat-chip" style={{ color: '#86efac' }}>
                        Temporary Power +{greenKnightTempPower(runtime.hp)}
                      </span>
                    ) : null}
                    {runtime && fighter.id === 'merlin' && runtime.treeMarkers ? (
                      <span className="tt-stat-chip" style={{ color: '#a5b4fc' }}>
                        Tree markers: {runtime.treeMarkers.length} placed • Pool {runtime.treePool ?? 0}
                      </span>
                    ) : null}
                    {fighter.partnerStartingPowerBonus ? (
                      <span className="tt-stat-chip" style={{ color: '#fde047' }}>
                        Partner +{fighter.partnerStartingPowerBonus} Start Power
                      </span>
                    ) : null}
                  </div>

                  <p style={{ margin: 0, fontSize: 13, color: 'var(--tt-text-soft)', lineHeight: 1.5 }}>
                    {fighter.bio}
                  </p>

                  <div className="tt-callout-box">
                    <Sparkles size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                    <strong>Special Mechanics:</strong> {fighter.specialSummary}
                  </div>

                  {healthIcons.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--tt-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Health Track Triggers
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {healthIcons.map(([hp, icon]) => (
                          <span
                            key={hp}
                            className="tt-stat-chip"
                            title={HEALTH_ICON_META[icon].label}
                            style={{ fontSize: 11, color: '#fde68a' }}
                          >
                            HP {hp}: {HEALTH_ICON_META[icon].badge}
                          </span>
                        ))}
                      </div>
                      {isTouch && (
                        <ul className="tt-health-key">
                          {Array.from(new Set(healthIcons.map(([, icon]) => icon))).map(
                            (icon) => (
                              <li key={icon}>
                                <strong>{HEALTH_ICON_META[icon].badge}</strong> —{' '}
                                {HEALTH_ICON_META[icon].label}
                              </li>
                            )
                          )}
                        </ul>
                      )}
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--tt-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                      Fighter Deck ({fighter.cards.length} Unique / 10 Cards — {isTouch ? 'Tap' : 'Click'} any to zoom)
                    </div>
                    <div className="tt-deck-breakdown">
                      {fighter.cards.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className="tt-mini-card-btn"
                          onClick={() => onSelectTarget({ kind: 'card', card: c })}
                        >
                          <img
                            src={c.imageUrl}
                            alt={c.name}
                            className="tt-mini-card-thumb"
                            loading="lazy"
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.name}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--tt-text-muted)' }}>
                              ×{c.copies} {c.isStartingCard ? '• Start' : ''}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="tt-legend-grid">
                  {ICON_LEGEND_ITEMS.map((item) => (
                    <div key={item.title} className="tt-legend-item">
                      <strong>{item.title}</strong>
                      {item.body}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // === MODE 3: OFFICIAL RULES & ICON LEGEND GUIDE ===
  return (
    <div
      className="tt-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Tag Team Rules & Icon Guide"
    >
      <div
        className="tt-inspector-modal is-guide"
        style={{ '--tt-modal-accent': '#fb923c', maxWidth: 760 } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tt-inspector-head" style={{ marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--tt-accent-bright)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              TAG TEAM — QUICK REFERENCE AID
            </div>
            <h2 className="font-display" style={{ margin: '3px 0 0', fontSize: 22, color: '#fff' }}>
              Arena Rules &amp; Icon Legend
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close reference"
          >
            <X size={16} />
          </button>
        </div>

        <div className="tt-inspector-tabs" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`tt-inspector-tab${guideTab === 'rules' ? ' is-active' : ''}`}
            onClick={() => setGuideTab('rules')}
          >
            <Swords size={12} style={{ display: 'inline', marginRight: 5 }} />
            Core Rules &amp; Timing
          </button>
          <button
            type="button"
            className={`tt-inspector-tab${guideTab === 'icons' ? ' is-active' : ''}`}
            onClick={() => setGuideTab('icons')}
          >
            <Shield size={12} style={{ display: 'inline', marginRight: 5 }} />
            Icons &amp; Status Tokens
          </button>
        </div>

        {guideTab === 'rules' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="tt-legend-item">
              <strong style={{ color: '#fde68a' }}>1. Never Shuffle Your Fight Deck!</strong>
              Start with your 2 Starting Cards (you may swap their order before Round 1 Turn #1). Every Round plays through your entire Fight Deck top-to-bottom without ever shuffling.
            </div>
            <div className="tt-legend-item">
              <strong style={{ color: '#fdba74' }}>2. FIGHT! Step — Simultaneous Timing</strong>
              Both players reveal their next card at the exact same time. Attack damage ALWAYS uses your Fighter’s Power at the <strong>beginning</strong> of the turn (Power gained or lost this turn applies next turn). Blocks negate ALL opposing Attacks, but never Direct Damage.
            </div>
            <div className="tt-legend-item">
              <strong style={{ color: '#7dd3fc' }}>3. BUILD! Step — Secret Deck Programming</strong>
              Draw 3 cards from your Build Deck. Secretly choose 1 and slide it into ANY slot of your Fight Deck while preserving the exact relative order of existing cards. Place the other 2 on the bottom of your Build Deck.
            </div>
            <div className="tt-legend-item">
              <strong style={{ color: '#6ee7b7' }}>4. Health Tracks, STOPs &amp; Victory</strong>
              Crossing or landing on a Health Track icon triggers it after HP movement (up or down). Reaching a <strong>STOP</strong> immediately halts further HP loss or healing that turn. Knock out an opposing Fighter (0 HP) or reach 5 Aflame! tokens to win!
            </div>
            <div className="tt-callout-box" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={15} />
              {isTouch ? (
                <span>
                  <strong>Tip:</strong> Tap any Fighter portrait, token badge, or card anywhere in the arena to inspect full official board art &amp; card details.
                </span>
              ) : (
                <span>
                  <strong>Tip:</strong> Click any Fighter portrait, token badge, or card anywhere in the arena to inspect full official board art &amp; card details. Press <kbd className="tt-kbd-hint">Space</kbd> to advance clashes and <kbd className="tt-kbd-hint">Esc</kbd> to close modals.
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="tt-legend-grid">
            {ICON_LEGEND_ITEMS.map((item) => (
              <div key={item.title} className="tt-legend-item">
                <strong>{item.title}</strong>
                {item.body}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
