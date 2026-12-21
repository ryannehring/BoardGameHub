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
import { TableDialog } from '../../hub/TableDialog';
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
  STAGES,
  KEY_BONUSES,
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
import { revivedSlots, rowNeed, stageOf, starsInPlay } from './engine';
import { cardImage, cardTitle, SPECIAL_TEXT } from './StagePanels';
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
  'lake',
  'swamp',
  'castle',
  'lost-forest',
  'fog',
  'festival',
];

const FIELD_TIPS: Record<FieldRule, string> = {
  mountain: 'Start low. A Rare takes up at least one number, so after 3 and a Rare the next card is 5 or more. Rares may follow a 9.',
  cave: 'Start high. After 7 and a Rare the next card is 5 or less. Rares may follow a 1.',
  camp: 'Only the touch rules and active curses apply.',
  valley: '2, 4, 6 and 8. Watch the touching colours.',
  riverbank: '1, 3, 5, 7 and 9.',
  forest: 'A 3 or a 5 may not sit next to a 4, and so on.',
  desert: '1 or 3 must follow a 2. 1 and 9 are not neighbours. A Rare in between still counts as a step.',
  grassland: '1, 2, 3, 4, 8 and 9. No 5, 6 or 7.',
  labyrinth: 'With an even number of spaces the two middle cards share a number. A space that mirrors a Rare takes any number.',
  lake: 'Any colour may start. Purple and Rares stand for the colour that is due. Two purples may not touch.',
  swamp: 'The Lake order again, but only 1, 2, 3, 4 and 5.',
  castle: 'Cards of the row’s colour and purple may touch. The same number may not repeat.',
  fog: 'The first number sets the row. Two cards of one colour may not touch.',
  'lost-forest': 'Next to a 4, the numbers 2, 3, 4, 5 and 6 are not allowed. Same colours may touch.',
  festival: 'While it lies open, each player may play one or two cards to the field and river.',
};

const ROW_BONUS_TEXT: Record<RowId, string> = {
  top: 'Lap 4 Reward: Place the Camp Mark over another open lane (turning it into an open Camp!).',
  mid: 'Lap 4 Reward: Immediately restore all 3 shared Heart tokens.',
  bot: 'Lap 4 Reward: Immediately light 1 Victory Star (Bottom Lap Star).',
};

const ROW_LABEL: Record<RowId, string> = {
  top: 'Top Lane',
  mid: 'Middle Lane',
  bot: 'Bottom Lane',
};

/** The extra rules of the stage on the table. */
const STAGE_RULES: Record<'A' | 'B' | 'C' | 'D' | 'E' | 'F', string[]> = {
  A: ['Win with 4 Stars. Playing the A Eternal ability cards counts towards one of them.'],
  B: [
    'All four B Eternals sleep in the top row. Each one you wake is a Key.',
    'The newest B Eternal sits on the Stage B card and is sealed with a 4 or any two cards. When the next one wakes it moves to the Revival Area with its curse back.',
    'A Star, or an A Eternal ability card, gives you a purple card of your choice.',
    'With the Festival open you may play one or two cards. B+: you must play two.',
  ],
  C: [
    'Two puzzles per level are open. Build either one anywhere on the field to gain its Key and open the next level.',
    'It counts only when the last card lands. Rares, the Minotaur and Camp count as any colour. Two-colour cards count as either.',
    'C+: both puzzles must stand at once, left one further left. Rares, Minotaur and Camp do not count.',
  ],
  D: [
    'A number on a Skull of its colour deals that much damage. Reach the next Key and the Gate Keeper is back at 20 HP. Extra damage is lost.',
    'After everyone has played (with 2 players: after two turns each) the Gate Keeper plays a card: Skulls go to the first row they fit.',
    'If the Gate Keeper deck runs out you lose. A Star gives you a White Skull.',
    'D+: the matching colour must land each Key. The Gate Keeper attacks after each one, and the last hit must be exact.',
  ],
  E: [
    'Complete your own tasks. Two bring your Key home. With 2 or 3 players, further tasks move the unused Keys.',
    '1st Star: signal discs. 2nd: all tasks are open. 3rd to 5th: all hands are shown once.',
    'Starting task: show a 1 to 5 of your colour at the 3rd or 4th Star. Two-colour cards count, Rares do not.',
    'E+: your tasks are done by the player before you. All Keys must be home before the 4th Star, and then everyone must hold a 1 to 5 of their colour.',
  ],
  F: [
    'Each goal gives a Key and a Key Bonus: the three hand Jewels, the River set of 5s and 7s, four covered discs, and four Stars.',
    'When the River holds five cards you may claim one set from it before it clears.',
    'Once per game you may move an Eternal you wake to your own area. Its curse is yours alone, and your disc is placed. With 2 players you may do it twice.',
    'The bottom row’s 4th lap wakes the Dragon: its 7 cards and a Gate Keeper card go under your deck, and four E Eternals arrive.',
    ...Object.values(KEY_BONUSES).map((bonus) => `Key Bonus, ${bonus.name}: ${bonus.text}`),
  ],
};

function eternalStatus(game: EternalState | null, id: EternalId): {
  label: string;
  tone: 'sleeping' | 'cursed' | 'sealed';
} {
  if (!game) return { label: `Row ${ETERNAL_BY_ID[id].code}`, tone: 'sleeping' };
  const rev = revivedSlots(game).find(({ slot }) => slot.eternal === id)?.slot;
  if (rev) {
    if (ETERNAL_BY_ID[id].power && !rev.jewel) return { label: ETERNAL_BY_ID[id].family === 'E' ? 'Awake' : 'Awake · HELPING', tone: 'sealed' };
    return rev.jewel
      ? { label: 'Sealed by Jewel ✓', tone: 'sealed' }
      : { label: 'Awakened · CURSE ACTIVE', tone: 'cursed' };
  }
  const row = (['top', 'mid', 'bot'] as RowId[]).find((rowId) => game.sleeping[rowId].includes(id));
  return { label: row ? `Sleeping · ${ROW_LABEL[row]}` : 'Not in this game', tone: 'sleeping' };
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
    () => (game ? revivedSlots(game).filter(({ slot }) => !slot.jewel && !ETERNAL_BY_ID[slot.eternal].power).length : 0),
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
            {et.ability !== 'none' && (
              <div className="ed-help-art-frame is-ability">
                <img src={ED_ASSETS.ability(et.id)} alt={`${et.name} Ability`} />
                <span className="ed-help-art-caption">Ability Card</span>
              </div>
            )}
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
                <span>
                  {et.family === 'E'
                    ? 'Curse: once, on waking'
                    : et.family === 'D'
                    ? 'Curse: helps until a Jewel ends it'
                    : status.tone === 'sealed'
                    ? 'Curse Sealed by Jewel'
                    : 'Curse While Unsealed'}
                </span>
              </div>
              <p>{et.curse}</p>
            </div>

            <div className="ed-help-callout is-ability">
              <div className="ed-help-callout-head">
                <Sparkles size={14} />
                <span>Eternal Ability Card{et.ability === 'stage' ? ' (Stage Card)' : ''}</span>
              </div>
              <p>{et.abilityDesc}</p>
              {et.ability === 'stage' && (
                <p>In Stages B, C, D and F it gives a Star Bonus instead. In Stage E it shows all hands (E+: restores 1 Heart).</p>
              )}
            </div>

            <div className="ed-help-meta-line">
              <span>Family: <strong>{et.family}</strong></span>
              <span>Goes under the waker&apos;s deck: <strong>8 cards</strong></span>
            </div>
          </div>
        </div>

        {/* Exact Printed 8-Card Deck Visual Composition */}
        {et.deck.length > 0 && <div className="ed-help-deck-section">
          <div className="ed-section-label">
            <span>
              <Layers size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              EXACT PRINTED 8-CARD ETERNAL DECK
            </span>
            <span className="ed-help-provenance" style={{ fontSize: 10, color: '#94a3b8' }}>Read from the printed cards</span>
          </div>
          <div className="ed-help-deck-grid">
            {et.deck.map((spec, idx) => {
              const imgSrc =
                spec.kind === 'ability'
                  ? ED_ASSETS.ability(et.id)
                  : spec.kind === 'rare'
                  ? ED_ASSETS.rare
                  : spec.kind === 'skull'
                  ? ED_ASSETS.skull(spec.suit as 'red')
                  : ED_ASSETS.card(spec.suit!, spec.n!);
              const label =
                spec.kind === 'ability'
                  ? '★ Ability'
                  : spec.kind === 'rare'
                  ? 'Wild Rare'
                  : spec.kind === 'skull'
                  ? `${suitLabel(spec.suit!)} Skull`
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
        </div>}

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
                {FIELD_TIPS[rule]}
                {!['castle', 'lost-forest', 'fog', 'labyrinth'].includes(rule) && (
                  <>
                    {' '}Touching cards may not share a <strong>Color</strong> or <strong>Number</strong>.
                  </>
                )}
              </p>
            </div>

            {activeRow && (
              <div className="ed-help-callout is-sealed">
                <div className="ed-help-callout-head">
                  <Star size={14} />
                  <span>{ROW_LABEL[activeRow]} Progression</span>
                </div>
                <p>
                  The lane takes 4, 5, 6, then 7 cards{game && rowState && !rowState.closed ? ` (now ${rowNeed(game, activeRow)})` : ''}. Each
                  full lane wakes one sleeping Eternal.{' '}
                  {game && game.sleeping[activeRow].length > 3 - rowState!.lap
                    ? 'The 4th lap wakes the last Eternal here.'
                    : ROW_BONUS_TEXT[activeRow]}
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

    if (card.kind === 'skull' || card.kind === 'special') {
      const lines =
        card.kind === 'special'
          ? [SPECIAL_TEXT[card.power].text]
          : card.suit === 'white'
          ? [
              'Play it on any coloured Skull on the field. Then a number of any colour may cover it.',
              'It cannot go to an empty space, the River or a Jewel.',
            ]
          : [
              'Play it at the end of a row. It must follow the colour rules, but not the number rules.',
              'It does not fill the space: a number of its colour or a Rare must cover it first, left to right.',
              'In Stage D the number that covers it is the damage dealt. It cannot go to the River (Stage F: only with the Key Rare).',
            ];
      return (
        <div className="ed-help-body">
          <div className="ed-help-field-hero">
            <div className="ed-help-field-art">
              <img src={cardImage(card)} alt={cardTitle(card)} />
            </div>
            <div className="ed-help-details-col">
              <div className="ed-help-title-row">
                <h3 className="font-display">{cardTitle(card)}</h3>
              </div>
              <div className="ed-help-callout is-gold">
                {lines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    const isRare = card.kind === 'rare';
    const [cA, cB] = card.kind === 'number' ? suitColors(card.suit) : (['yellow', 'yellow'] as const);
    const isDual = card.kind === 'number' && cA !== cB;
    const cursedBy = activeCurseForCard(game, card);
    const imgSrc = cardImage(card);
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
                  touch rules, and acts as any color or number in Jewel Forge recipes. On Mountain and Cave it still
                  takes up one number: after 3 and a Rare, the next card is 5 or more.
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
            <span>{!game || stageOf(game) === 'A' ? 'Stage A: light 4 Stars to win' : stageOf(game) === 'F' ? '4 Stars earn a Key' : 'Stars give a Star Bonus'}</span>
          </div>
          <div className="ed-help-star-list">
            {(game ? starsInPlay(game) : (['jewels-3', 'jewels-6', 'nine', 'one-five-nine', 'bottom-lap', 'abilities'] as const)).map((sid) => {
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
              River and gives a River Bonus. With no bonus left, the team loses!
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

      <div className="ed-help-stage-list">
        {STAGES.map((stage) => (
          <div key={stage.id} className={game && game.stage === stage.id ? 'is-now' : ''}>
            <strong>
              Stage {stage.id} · {stage.name}
            </strong>
            <span>{stage.goal}</span>
            {stage.plus && (
              <small>
                {stage.id}+: {stage.plus}
              </small>
            )}
          </div>
        ))}
      </div>
      {game?.stage && <div className="ed-help-callout is-gold ed-help-stage-rules">{STAGE_RULES[game.stage]!.map((line) => <p key={line}>{line}</p>)}</div>}

      <div className="ed-help-rules-footer">
        <div className="ed-help-tip-chip">
          <Waves size={14} color="#38bdf8" />
          <span>
            <strong>Awakening:</strong> A lane needs 4 cards on its first lap, then 5, 6 and 7. Filling it wakes an
            Eternal: its 8 cards go under your deck and its Curse starts.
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
                    {status.tone === 'sealed' ? (et.power ? 'Awake' : 'Sealed ✓') : status.tone === 'cursed' ? 'CURSE' : et.family}
                  </span>
                </div>
                <div className="ed-help-et-curse">{et.power ? et.curse : `Curse: ${et.curse}`}</div>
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
    <TableDialog
      className="bgh-dialog-frame"
      maxWidth={860}
      label="Eternal Decks Reference Guide"
      onDismiss={onClose}
    >
      <div className="ed-modal-card ed-help-modal">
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
                : cardTitle(target.card)}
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
            {isPhone ? ' Eternals' : ' All Eternals'}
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
    </TableDialog>
  );
};
