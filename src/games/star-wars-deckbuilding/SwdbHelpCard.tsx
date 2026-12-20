import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Coins,
  Crosshair,
  Heart,
  Layers,
  Maximize2,
  Minimize2,
  Shield,
  Sparkles,
  Star,
  Swords,
  X,
} from 'lucide-react';
import { useIsTouch } from '../../hub/useViewport';
import { FactionEmblem, PlanetOrb } from './CardView';
import { BASES, CARDS } from './data';
import { factionLong, factionShort } from './factions';

const ALL_FACTION_IDS: FactionId[] = ['empire', 'rebel', 'republic', 'separatist', 'mandalorian'];
import type { BaseDef, CardAffiliation, CardDef, CardInstance, FactionId } from './types';

export type HelpInspectTarget =
  | { kind: 'card'; def: CardDef; instance?: CardInstance }
  | { kind: 'base'; def: BaseDef }
  | null;

export type HelpTab = 'inspect' | 'rules' | 'keywords' | 'bases' | 'catalog';

export interface SwdbHelpCardProps {
  target: HelpInspectTarget;
  initialTab?: HelpTab;
  onSelectTarget: (target: HelpInspectTarget) => void;
  onClose: () => void;
}

interface KeywordNote {
  title: string;
  body: string;
}

function extractContextNotes(target: NonNullable<HelpInspectTarget>): KeywordNote[] {
  const notes: KeywordNote[] = [];
  if (target.kind === 'base') {
    notes.push({
      title: 'Planetary Base',
      body: 'Enemy attacks must destroy all defending Capital Ships before attacking your Base (excess damage never spills over onto another ship or your Base). Destroy 3 enemy Bases to win.',
    });
    if (/exile/i.test(target.def.abilityText)) {
      notes.push({
        title: 'Exile',
        body: 'Exiled cards are permanently removed from the match to thin weak starters out of your deck.',
      });
    }
    if (/force/i.test(target.def.abilityText)) {
      notes.push({
        title: 'Balance of the Force',
        body: 'Pulls the Force marker toward your side. Holding the Force unlocks bonus effects; max Force grants +1 Resource each turn.',
      });
    }
    return notes;
  }

  const { def } = target;
  if (def.type === 'capital-ship') {
    notes.push({
      title: 'Capital Ship',
      body: 'Stays in play between turns, produces its Resources & Attack every turn (can attack enemy ships, bases, or Galaxy Row units), and must be destroyed before your Base can be attacked.',
    });
  }
  if (def.unique) {
    notes.push({
      title: 'Unique (★)',
      body: 'Only 1 copy exists in the Galaxy Deck. Synergizes with cards like Chewbacca and Millennium Falcon.',
    });
  }
  if (def.force > 0 || /force/i.test(def.abilityText)) {
    notes.push({
      title: 'Balance of the Force',
      body: 'Moves the Force track toward your faction. "If the Force is with you" triggers whenever the marker is on your side (1–3).',
    });
  }
  if (/exile/i.test(def.abilityText)) {
    notes.push({
      title: 'Exile',
      body: 'Removes a card permanently from the game so your deck cycles stronger cards faster.',
    });
  }
  if (def.targetValue !== undefined && def.reward) {
    const verb =
      def.affiliation === 'rebel'
        ? 'Bounty Hunt (Empire)'
        : def.affiliation === 'empire'
        ? 'Sabotage (Rebels)'
        : def.affiliation === 'neutral'
        ? 'Galaxy Row Target'
        : `Enemy Target (${factionLong(def.affiliation)})`;
    notes.push({
      title: verb,
      body: `Opposing ready Units and Capital Ships with Attack ≥ ${def.targetValue} can defeat this card in the Galaxy Row to claim: ${def.reward.summary}.`,
    });
  }
  return notes;
}

export const SwdbHelpCard: React.FC<SwdbHelpCardProps> = ({
  target,
  initialTab,
  onSelectTarget,
  onClose,
}) => {
  const defaultTab: HelpTab = initialTab ?? (target ? 'inspect' : 'rules');
  const [tab, setTab] = useState<HelpTab>(defaultTab);
  const [fullArt, setFullArt] = useState(false);
  const [baseFilter, setBaseFilter] = useState<'all' | FactionId>('all');
  const [cardFilter, setCardFilter] = useState<'all' | CardAffiliation>('all');
  // Touch-only devices: no key caps in the rules text, no keyboard cheat sheet.
  const isTouch = useIsTouch();

  useEffect(() => {
    if (target) {
      setTab('inspect');
      setFullArt(false);
    } else if (initialTab) {
      setTab(initialTab);
    }
  }, [target, initialTab]);

  const filteredBases = BASES.filter((b) => baseFilter === 'all' || b.faction === baseFilter);
  const filteredCards = CARDS.filter((c) => cardFilter === 'all' || c.affiliation === cardFilter);

  const inspectIsBase = target?.kind === 'base';
  const inspectIsShip = target?.kind === 'card' && target.def.type === 'capital-ship';
  const inspectIsLandscape = inspectIsBase || inspectIsShip;
  const inspectAffiliation = target
    ? target.kind === 'base'
      ? target.def.faction
      : target.def.affiliation
    : 'neutral';

  const contextNotes = target ? extractContextNotes(target) : [];

  return (
    <div
      className="modal-backdrop sw-help-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Galactic Holo-Reference & Card Inspector"
    >
      <div
        className={`sw-help-sheet sw-aff-${inspectAffiliation}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Holo Header */}
        <div className="sw-help-header">
          <div className="sw-help-brand">
            <span className="sw-help-kicker">HOLONET ARCHIVE</span>
            <h2>
              {tab === 'inspect' && target
                ? target.def.name
                : tab === 'rules'
                ? 'Core Rules Reference'
                : tab === 'keywords'
                ? 'Keywords & Balance of the Force'
                : tab === 'bases'
                ? 'All 20 Planetary Bases'
                : `Galaxy Card Catalog (${CARDS.length})`}
            </h2>
          </div>

          <div className="sw-help-header-actions">
            {tab === 'inspect' && target?.def.imageUrl && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setFullArt((v) => !v)}
              >
                {fullArt ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {fullArt ? 'Split View' : 'Full Card'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Close reference"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="sw-help-tabs" role="tablist">
          {target && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inspect'}
              className={`sw-help-tab ${tab === 'inspect' ? 'active' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <Sparkles size={13} /> Inspected {target.kind === 'base' ? 'Base' : 'Card'}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`sw-help-tab ${tab === 'rules' ? 'active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={13} /> Core Rules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'keywords'}
            className={`sw-help-tab ${tab === 'keywords' ? 'active' : ''}`}
            onClick={() => setTab('keywords')}
          >
            <Swords size={13} /> Keywords &amp; Force
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'bases'}
            className={`sw-help-tab ${tab === 'bases' ? 'active' : ''}`}
            onClick={() => setTab('bases')}
          >
            <Shield size={13} /> All {BASES.length} Bases
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'catalog'}
            className={`sw-help-tab ${tab === 'catalog' ? 'active' : ''}`}
            onClick={() => setTab('catalog')}
          >
            <Layers size={13} /> Card Catalog
          </button>
        </div>

        {/* Body Content */}
        <div className="sw-help-body">
          {/* === TAB 1: CONTEXTUAL INSPECTOR === */}
          {tab === 'inspect' && target && (
            <div className={`sw-help-inspect-layout ${fullArt ? 'is-full-art' : ''}`}>
              <div className="sw-help-art-col">
                {target.def.imageUrl ? (
                  <img
                    src={target.def.imageUrl}
                    alt={target.def.name}
                    className={`sw-help-card-art ${inspectIsLandscape ? 'is-landscape' : 'is-portrait'}`}
                  />
                ) : target.kind === 'base' ? (
                  <div className="sw-help-art-fallback">
                    <PlanetOrb base={target.def} size={96} />
                  </div>
                ) : (
                  <div className="sw-help-art-fallback">
                    <FactionEmblem affiliation={target.def.affiliation} size={56} />
                  </div>
                )}
              </div>

              {!fullArt && (
                <div className="sw-help-detail-col">
                  <div className="sw-help-identity-row">
                    <span className={`sw-faction-chip is-${inspectAffiliation}`}>
                      <FactionEmblem affiliation={inspectAffiliation} size={13} />
                      {inspectAffiliation === 'neutral' ? 'Neutral' : factionLong(inspectAffiliation)}
                    </span>
                    <span className="sw-help-type-chip">
                      {target.kind === 'base'
                        ? target.def.isStarting
                          ? 'Starting Base'
                          : 'Planetary Base'
                        : target.def.type === 'capital-ship'
                        ? 'Capital Ship'
                        : 'Unit'}
                    </span>
                    {target.kind === 'card' && target.def.unique && (
                      <span className="sw-help-unique-chip">
                        <Star size={11} /> Unique
                      </span>
                    )}
                    {target.kind === 'base' && target.def.isStarterPool && !target.def.isStarting && (
                      <span className="sw-help-type-chip">Starter Pool</span>
                    )}
                  </div>

                  {target.kind === 'card' && target.def.traits.length > 0 && (
                    <div className="sw-help-traits-row">
                      {target.def.traits.map((tr) => (
                        <span key={tr} className="sw-help-trait-pill">
                          {tr}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Stat Pills */}
                  <div className="sw-help-stats-grid">
                    {target.kind === 'base' ? (
                      <div className="sw-help-stat-box is-hp">
                        <Heart size={15} />
                        <div>
                          <small>Base HP</small>
                          <strong>{target.def.hp}</strong>
                        </div>
                      </div>
                    ) : (
                      <>
                        {target.def.cost > 0 && (
                          <div className="sw-help-stat-box is-res">
                            <Coins size={15} />
                            <div>
                              <small>Cost</small>
                              <strong>{target.def.cost}</strong>
                            </div>
                          </div>
                        )}
                        {target.def.attack > 0 && (
                          <div className="sw-help-stat-box is-atk">
                            <Swords size={15} />
                            <div>
                              <small>Attack</small>
                              <strong>
                                {target.def.attack + (target.instance?.bonusAttack ?? 0)}
                                {target.instance && target.instance.bonusAttack > 0
                                  ? ` (+${target.instance.bonusAttack})`
                                  : ''}
                              </strong>
                            </div>
                          </div>
                        )}
                        {target.def.resources > 0 && (
                          <div className="sw-help-stat-box is-res">
                            <Coins size={15} />
                            <div>
                              <small>Resources</small>
                              <strong>+{target.def.resources}</strong>
                            </div>
                          </div>
                        )}
                        {target.def.force > 0 && (
                          <div className="sw-help-stat-box is-force">
                            <Sparkles size={15} />
                            <div>
                              <small>Force</small>
                              <strong>+{target.def.force}</strong>
                            </div>
                          </div>
                        )}
                        {target.def.hp !== undefined && (
                          <div className="sw-help-stat-box is-hp">
                            <Shield size={15} />
                            <div>
                              <small>Ship HP</small>
                              <strong>
                                {target.instance
                                  ? `${Math.max(0, target.def.hp - target.instance.damage)} / ${target.def.hp}`
                                  : target.def.hp}
                              </strong>
                            </div>
                          </div>
                        )}
                        {target.def.copiesInGalaxy > 0 && (
                          <div className="sw-help-stat-box is-meta">
                            <Layers size={15} />
                            <div>
                              <small>Galaxy Deck</small>
                              <strong>×{target.def.copiesInGalaxy}</strong>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Exact Ability Box */}
                  <div className="sw-help-ability-box">
                    <div className="sw-help-section-label">CARD ABILITY TEXT</div>
                    <p>{target.def.abilityText}</p>
                  </div>

                  {/* Galaxy Row Bounty / Sabotage Target Strip */}
                  {target.kind === 'card' &&
                    target.def.targetValue !== undefined &&
                    target.def.reward && (
                      <div className="sw-help-bounty-box">
                        <div className="sw-help-bounty-head">
                          <Crosshair size={14} />
                          <span>
                            {target.def.affiliation === 'rebel'
                              ? 'EMPIRE BOUNTY TARGET'
                              : target.def.affiliation === 'empire'
                              ? 'REBEL SABOTAGE TARGET'
                              : target.def.affiliation === 'neutral'
                              ? 'GALAXY ROW TARGET'
                              : 'ENEMY TARGET'}
                          </span>
                        </div>
                        <div className="sw-help-bounty-body">
                          <span>
                            Target Value: <strong>{target.def.targetValue} Attack</strong>
                          </span>
                          <span>→</span>
                          <span className="sw-help-bounty-reward">
                            Reward: <strong>{target.def.reward.summary}</strong>
                          </span>
                        </div>
                      </div>
                    )}

                  {/* Contextual Keyword Explanations */}
                  {contextNotes.length > 0 && (
                    <div className="sw-help-notes">
                      <div className="sw-help-section-label">TACTICAL RULES CONTEXT</div>
                      {contextNotes.map((note) => (
                        <div key={note.title} className="sw-help-note-row">
                          <strong>{note.title}:</strong> {note.body}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* === TAB 2: CORE RULES === */}
          {tab === 'rules' && (
            <div className="sw-help-rules-grid">
              <div className="sw-help-rule-card">
                <div className="sw-help-rule-head">
                  <Shield size={16} />
                  <h4>Victory Objective</h4>
                </div>
                <p>
                  Be the first commander to destroy <strong>3 enemy Bases</strong> (or 4 in Extended
                  mode). Both players begin with an 8 HP Starting Base (<strong>Lothal</strong> for
                  Empire, <strong>Dantooine</strong> for Rebels). Whenever your Base is destroyed,
                  choose a fresh Base from your available pool at the start of your next turn.
                </p>
              </div>

              <div className="sw-help-rule-card">
                <div className="sw-help-rule-head">
                  <Layers size={16} />
                  <h4>Turn Sequence</h4>
                </div>
                <p>
                  On your turn, take actions in any order: <strong>Play cards</strong> from your hand{' '}
                  {isTouch ? (
                    '(or tap Play All)'
                  ) : (
                    <>
                      (or press <kbd>A</kbd> for Play All)
                    </>
                  )}
                  , activate Unit/Base abilities,{' '}
                  <strong>Buy</strong> faction/Neutral cards from the Galaxy Row, and{' '}
                  <strong>Declare Attacks</strong>. At End Turn, discard played Units and remaining
                  hand, then draw 5 fresh cards. Capital Ships remain in play!
                </p>
              </div>

              <div className="sw-help-rule-card">
                <div className="sw-help-rule-head">
                  <Crosshair size={16} />
                  <h4>Galaxy Row: Buy vs Bounty / Sabotage</h4>
                </div>
                <p>
                  Spend <strong>Resources</strong> to purchase your faction&apos;s cards, Neutral
                  cards, or Outer Rim Pilots (cost 2). Use ready <strong>Units &amp; Capital Ships</strong>{' '}
                  to attack opposing Units in the Galaxy Row (Capital Ships in the Galaxy Row cannot be
                  targeted directly): if Attack ≥ Target Value, the card is discarded, replaced, and you
                  immediately claim its printed <strong>Reward</strong>.
                </p>
              </div>

              <div className="sw-help-rule-card">
                <div className="sw-help-rule-head">
                  <Swords size={16} />
                  <h4>Capital Ships &amp; Zero-Spillover Combat</h4>
                </div>
                <p>
                  Enemy <strong>Capital Ships</strong> shield the enemy Base — while any enemy Capital
                  Ship is in play, each attack must target a single Capital Ship (you cannot attack the
                  Base until 0 enemy Capital Ships remain). Excess damage from an attack on a Capital
                  Ship <strong>never spills over</strong> to another ship or the Base; remaining ready
                  attackers can declare separate follow-up attacks!
                </p>
              </div>
            </div>
          )}

          {/* === TAB 3: KEYWORDS & FORCE === */}
          {tab === 'keywords' && (
            <div className="sw-help-keywords-wrap">
              <div className="sw-help-force-diagram">
                <div className="sw-help-section-label">BALANCE OF THE FORCE TRACK (-3 TO +3)</div>
                <div className="sw-help-force-nodes">
                  {[-3, -2, -1, 0, 1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className={`sw-help-force-cell ${
                        n < 0 ? 'is-empire' : n > 0 ? 'is-rebel' : 'is-neutral'
                      }`}
                    >
                      <strong>{n === 0 ? '0' : Math.abs(n)}</strong>
                      <span>
                        {n === -3
                          ? 'Empire +1 Res'
                          : n === 3
                          ? 'Rebels +1 Res'
                          : n === 0
                          ? 'Balanced'
                          : n < 0
                          ? 'Empire'
                          : 'Rebels'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="sw-help-force-caption">
                  Rebels begin at <strong>+3</strong> (Empire takes Turn 1). Whenever the marker is on
                  your side (1–3), <strong>&ldquo;the Force is with you&rdquo;</strong> triggers bonus
                  card effects. Starting your turn at max (3) grants <strong>+1 Resource</strong>.
                </p>
              </div>

              <div className="sw-help-rules-grid">
                <div className="sw-help-rule-card">
                  <h4>Bounty Hunt &amp; Sabotage</h4>
                  <p>
                    Empire <strong>Bounty Hunts</strong> Rebel units in the Galaxy Row; Rebels{' '}
                    <strong>Sabotage</strong> Empire units. Both ready Units and deployed Capital Ships
                    can attack opposing units in the Galaxy Row, while Capital Ships <em>in</em> the
                    Galaxy Row cannot be attacked (only destroyed by special effects like Hammerhead
                    Corvette or Death Star).
                  </p>
                </div>
                <div className="sw-help-rule-card">
                  <h4>Exile</h4>
                  <p>
                    Permanently removes a card from the match into the Exile pile. Thinning starter
                    Shuttles lets you draw power cards and heroes far more frequently.
                  </p>
                </div>
                <div className="sw-help-rule-card">
                  <h4>Outer Rim Pilots</h4>
                  <p>
                    Always available beside the Galaxy Row for <strong>2 Resources</strong>. Provides
                    +2 Resources when played and can be exiled from play for +1 Force.
                  </p>
                </div>
                {!isTouch && (
                  <div className="sw-help-rule-card">
                    <h4>Keyboard Shortcuts</h4>
                    <p>
                      Press <kbd>A</kbd> to <strong>Play All</strong> simple cards in your hand,{' '}
                      <kbd>G</kbd> for Rules &amp; Reference, <kbd>P</kbd> to Peek Board during cutscenes or
                      choice modals, and <kbd>Esc</kbd> to close any modal, Battle Log drawer, or clear
                      selected attackers.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 4: ALL 20 BASES === */}
          {tab === 'bases' && (
            <div>
              <div className="sw-filter-row">
                {(['all', ...ALL_FACTION_IDS] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn btn-sm ${baseFilter === f ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setBaseFilter(f)}
                  >
                    {f === 'all'
                      ? `All ${BASES.length} Bases`
                      : `${factionShort(f)} (${BASES.filter((b) => b.faction === f).length})`}
                  </button>
                ))}
              </div>
              <div className="sw-base-choice-grid">
                {filteredBases.map((base) => (
                  <button
                    key={base.id}
                    type="button"
                    className={`sw-base-choice-card sw-aff-${base.faction}`}
                    onClick={() => onSelectTarget({ kind: 'base', def: base })}
                  >
                    {base.imageUrl && (
                      <div className="sw-base-choice-img-wrap">
                        <img
                          src={base.imageUrl}
                          alt={base.name}
                          loading="lazy"
                          className="sw-base-choice-img"
                        />
                      </div>
                    )}
                    <div className="sw-base-choice-head">
                      <PlanetOrb base={base} size={30} />
                      <div>
                        <strong>{base.name}</strong>
                        <span className="sw-base-hp-badge">
                          {factionShort(base.faction)} · {base.hp} HP
                        </span>
                      </div>
                    </div>
                    <p>{base.abilityText}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* === TAB 5: CARD CATALOG === */}
          {tab === 'catalog' && (
            <div>
              <div className="sw-filter-row">
                {(['all', ...ALL_FACTION_IDS, 'neutral'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn btn-sm ${cardFilter === f ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setCardFilter(f)}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="sw-help-catalog-grid">
                {filteredCards.map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    className={`sw-help-catalog-item sw-aff-${def.affiliation}`}
                    onClick={() => onSelectTarget({ kind: 'card', def })}
                  >
                    {def.imageUrl && (
                      <img
                        src={def.imageUrl}
                        alt={def.name}
                        loading="lazy"
                        className={`sw-help-catalog-thumb ${
                          def.type === 'capital-ship' ? 'is-landscape' : 'is-portrait'
                        }`}
                      />
                    )}
                    <div className="sw-help-catalog-meta">
                      <strong>
                        {def.unique ? '★ ' : ''}
                        {def.name}
                      </strong>
                      <span>
                        {def.cost > 0 ? `Cost ${def.cost}` : 'Starter'}
                        {def.attack > 0 ? ` · ${def.attack} Atk` : ''}
                        {def.resources > 0 ? ` · ${def.resources} Res` : ''}
                        {def.force > 0 ? ` · ${def.force} Force` : ''}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
