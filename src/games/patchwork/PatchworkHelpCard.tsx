import React, { useEffect, useState } from 'react';
import { BookOpen, Bot, Clock, Grid, Sparkles, X } from 'lucide-react';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { useIsTouch } from '../../hub/useViewport';
import { automaCardFace, PATCHWORK_ASSETS } from './assets';
import {
  AUTOMA_FILTER_LABEL,
  AUTOMA_FILTER_TEXT,
  AUTOMA_LEVELS,
  AUTOMA_NORMAL_DECK,
  AUTOMA_TACTICAL_DECK,
  ROMAN,
} from './automa';
import {
  BONUS_7X7_POINTS,
  BUTTON_INCOME_SPACES,
  EMPTY_SQUARE_PENALTY,
  LEATHER_PATCH_SPACES,
  PATCH_BY_ID,
  PATCH_CATALOG,
  STARTING_BUTTONS,
  TRACK_LAST_SPACE,
} from './data';
import { PatchTileArt } from './PatchTileArt';

export type HelpInspectTarget =
  | { kind: 'rules' }
  | { kind: 'scoring' }
  | { kind: 'catalog' }
  | { kind: 'automa' }
  | { kind: 'patch'; patchId: string }
  | { kind: 'space'; space: number };

export interface PatchworkHelpCardProps {
  target: HelpInspectTarget;
  onClose: () => void;
}

export const PatchworkHelpCard: React.FC<PatchworkHelpCardProps> = ({
  target,
  onClose,
}) => {
  // Keyboard hints (R / F) mean nothing on a touch screen: name the on-screen buttons instead.
  const isTouch = useIsTouch();
  const [tab, setTab] = useState<'inspect' | 'rules' | 'scoring' | 'catalog' | 'automa'>(() => {
    if (target.kind === 'patch' || target.kind === 'space') return 'inspect';
    if (target.kind === 'scoring') return 'scoring';
    if (target.kind === 'catalog') return 'catalog';
    if (target.kind === 'automa') return 'automa';
    return 'rules';
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const inspectedPatch =
    target.kind === 'patch' ? PATCH_BY_ID[target.patchId] ?? null : null;

  const inspectedSpace = target.kind === 'space' ? target.space : null;

  return (
    <div
      className="pw-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Patchwork Rules and Catalog"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pw-help-modal">
        <div className="pw-help-head">
          <div>
            <div className="pw-help-kicker">
              <BookOpen size={13} /> UWE ROSENBERG’S PATCHWORK · FIELD GUIDE
            </div>
            <h2>Tailor’s Rules, Track & Patch Catalog</h2>
          </div>
          <button
            type="button"
            className="pw-icon-close"
            onClick={onClose}
            aria-label="Close rules and catalog"
          >
            <X size={17} />
          </button>
        </div>

        <div className="pw-help-tabs" role="tablist">
          {(inspectedPatch || inspectedSpace !== null) && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inspect'}
              className={`pw-help-tab ${tab === 'inspect' ? 'is-active' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <Sparkles size={13} /> Inspected Item
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`pw-help-tab ${tab === 'rules' ? 'is-active' : ''}`}
            onClick={() => setTab('rules')}
          >
            <BookOpen size={13} /> Turn Rules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'scoring'}
            className={`pw-help-tab ${tab === 'scoring' ? 'is-active' : ''}`}
            onClick={() => setTab('scoring')}
          >
            <Clock size={13} /> Track & Scoring
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'catalog'}
            className={`pw-help-tab ${tab === 'catalog' ? 'is-active' : ''}`}
            onClick={() => setTab('catalog')}
          >
            <Grid size={13} /> All 33 Patches
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'automa'}
            className={`pw-help-tab ${tab === 'automa' ? 'is-active' : ''}`}
            onClick={() => setTab('automa')}
          >
            <Bot size={13} /> Solo Automa
          </button>
        </div>

        <div className="pw-help-body">
          {tab === 'inspect' && inspectedPatch && (
            <div className="pw-inspect-card">
              <div className="pw-inspect-art">
                <PatchTileArt
                  cells={inspectedPatch.cells}
                  color={inspectedPatch.color}
                  accent={inspectedPatch.accent}
                  pattern={inspectedPatch.pattern}
                  buttonIncome={inspectedPatch.buttonIncome}
                  cellSize={36}
                  showButtons
                />
              </div>
              <div className="pw-inspect-info">
                <span className="pw-inspect-badge">
                  Patch #{inspectedPatch.index} · {inspectedPatch.fabricLabel}
                </span>
                <h3>{inspectedPatch.name}</h3>
                <div className="pw-inspect-stats">
                  <div>
                    <small>Button Cost</small>
                    <strong>{inspectedPatch.buttonCost}</strong>
                  </div>
                  <div>
                    <small>Time Cost</small>
                    <strong>{inspectedPatch.timeCost}</strong>
                  </div>
                  <div>
                    <small>Button Income</small>
                    <strong>+{inspectedPatch.buttonIncome}</strong>
                  </div>
                  <div>
                    <small>Quilt Coverage</small>
                    <strong>{inspectedPatch.cells.length} squares</strong>
                  </div>
                </div>
                <p>
                  Covers <strong>{inspectedPatch.cells.length}</strong> squares on your 9×9 quilt
                  (preventing <strong>−{inspectedPatch.cells.length * EMPTY_SQUARE_PENALTY}</strong>{' '}
                  in empty-space penalties).{' '}
                  {isTouch ? (
                    'Can be freely turned and mirrored with the Rotate and Flip buttons before stitching.'
                  ) : (
                    <>
                      Can be freely rotated (<code>R</code>) and mirrored (<code>F</code>) before
                      stitching.
                    </>
                  )}
                  {inspectedPatch.isStarterAnchor
                    ? ' This 1×2 domino anchors the Neutral Spool at the start of every match.'
                    : ''}
                </p>
              </div>
            </div>
          )}

          {tab === 'inspect' && inspectedSpace !== null && (
            <div className="pw-inspect-card">
              <div className="pw-inspect-art">
                <img
                  src={
                    LEATHER_PATCH_SPACES.includes(inspectedSpace)
                      ? PATCHWORK_ASSETS.tokens.leatherPatch
                      : BUTTON_INCOME_SPACES.includes(inspectedSpace)
                      ? PATCHWORK_ASSETS.tokens.button1
                      : PATCHWORK_ASSETS.tokens.neutralSpool
                  }
                  alt={`Space ${inspectedSpace}`}
                  className="pw-inspect-token-img"
                />
              </div>
              <div className="pw-inspect-info">
                <span className="pw-inspect-badge">Time Track Space {inspectedSpace} / {TRACK_LAST_SPACE}</span>
                <h3>
                  {inspectedSpace === 0
                    ? 'Starting Space (Space 0)'
                    : inspectedSpace === TRACK_LAST_SPACE
                    ? 'Final Space (Space 53)'
                    : LEATHER_PATCH_SPACES.includes(inspectedSpace)
                    ? `Special 1×1 Leather Patch (Space ${inspectedSpace})`
                    : BUTTON_INCOME_SPACES.includes(inspectedSpace)
                    ? `Button Income Threshold (Space ${inspectedSpace})`
                    : `Standard Time Space ${inspectedSpace}`}
                </h3>
                <p>
                  {inspectedSpace === 0
                    ? 'Both tailors begin stacked on Space 0 with 5 buttons. Whoever sits on top takes the opening turn.'
                    : inspectedSpace === TRACK_LAST_SPACE
                    ? 'Reaching Space 53 triggers the 9th and final Button Income. When both tailors reach Space 53, the match ends immediately. In a tied score, whoever arrived here first wins!'
                    : LEATHER_PATCH_SPACES.includes(inspectedSpace)
                    ? 'The first tailor to land on or pass this space immediately claims the free 1×1 Leather Patch and stitches it onto any empty square on their quilt.'
                    : BUTTON_INCOME_SPACES.includes(inspectedSpace)
                    ? 'Landing on or passing this space triggers Button Income: collect buttons equal to the total button symbols stitched onto your quilt.'
                    : 'Every step forward brings you closer to upcoming Button Income markers and Special 1×1 Leather Patches. Remember: whoever is furthest behind always takes the next turn!'}
                </p>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="pw-rules-grid">
              <div className="pw-rule-box">
                <h4>1. Turn Order (Time Track)</h4>
                <p>
                  Whoever’s Time Token is <strong>further behind</strong> on the spiral Time Track
                  always takes the next turn — you may take multiple turns in a row! If both tokens
                  share the same space, whoever landed there <strong>most recently (on top)</strong>{' '}
                  goes next.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>2. Option A — Advance & Collect Buttons</h4>
                <p>
                  Move your Time Token directly to the space <strong>1 step in front of</strong>{' '}
                  your opponent (capped at Space {TRACK_LAST_SPACE}). Collect{' '}
                  <strong>1 button per space moved</strong>, plus any Button Income or unclaimed
                  1×1 Leather Patches you cross.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>3. Option B — Buy & Stitch a Patch</h4>
                <p>
                  Choose <strong>1 of the next 3 patches clockwise</strong> after the Neutral Spool.
                  Pay its Button Cost, move the Neutral Spool to its gap,{' '}
                  {isTouch ? (
                    'rotate or flip it,'
                  ) : (
                    <>
                      rotate (<code>R</code>) or flip (<code>F</code>) it,
                    </>
                  )}{' '}
                  stitch it onto empty squares of your 9×9 quilt, then advance your Time Token by its
                  Time Cost.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>4. Income First? Patch First!</h4>
                <p>
                  When buying a patch, you stitch it onto your quilt <strong>before</strong> moving
                  your Time Token — so if that move crosses a Button Income marker, the newly
                  stitched patch’s buttons count immediately!
                </p>
              </div>
            </div>
          )}

          {tab === 'scoring' && (
            <div className="pw-rules-grid">
              <div className="pw-rule-box">
                <h4>Final Score Formula</h4>
                <p className="pw-formula">
                  <strong>Score</strong> = Buttons + (7×7 Bonus: +{BONUS_7X7_POINTS}) − (
                  {EMPTY_SQUARE_PENALTY} × Empty Quilt Squares)
                </p>
                <p>
                  Scores can be negative! Both tailors start with {STARTING_BUTTONS} buttons on an
                  81-square quilt. Tiebreaker: whoever reached Space {TRACK_LAST_SPACE} first wins.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>7×7 Special Bonus Tile (+{BONUS_7X7_POINTS} Buttons)</h4>
                <div className="pw-rule-with-icon">
                  <img
                    src={PATCHWORK_ASSETS.tokens.bonus7x7}
                    alt="7x7 Special Bonus Tile"
                    className="pw-rule-icon-img"
                  />
                  <p>
                    The <strong>first</strong> tailor to completely fill any contiguous{' '}
                    <strong>7×7 square</strong> anywhere on their 9×9 quilt immediately claims the
                    crimson rosette for +{BONUS_7X7_POINTS} end-game points!
                  </p>
                </div>
              </div>
              <div className="pw-rule-box">
                <h4>9 Button Income Spaces</h4>
                <p>
                  Spaces <strong>{BUTTON_INCOME_SPACES.join(', ')}</strong>. Crossing or landing on
                  each space pays out buttons equal to all sewn buttons on your quilt.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>5 Special 1×1 Leather Patches</h4>
                <div className="pw-rule-with-icon">
                  <img
                    src={PATCHWORK_ASSETS.tokens.leatherPatch}
                    alt="1x1 Leather Patch"
                    className="pw-rule-icon-img"
                  />
                  <p>
                    Spaces <strong>{LEATHER_PATCH_SPACES.join(', ')}</strong>. First player to reach
                    or pass each space claims it for free and stitches it into any open square.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'automa' && (
            <div className="pw-rules-grid">
              <div className="pw-rule-box">
                <h4>Setup</h4>
                <p>
                  Automa gets no quilt and no buttons. Pick the <strong>normal</strong> deck (cards
                  1–12) or the <strong>tactical</strong> deck (13–24, whose backs show the next
                  card's buttons). Shuffle it and discard 2 cards unseen. A button marks the 7×7
                  space for your level. You always take the first turn.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>Automa's turn</h4>
                <p>
                  Reveal the top card. Its top number is how many virtual buttons Automa may spend;
                  it never pays real buttons. Of the next 3 patches: <strong>none</strong> affordable
                  → it passes (no buttons for passing); <strong>one</strong> → it takes that;{' '}
                  <strong>more</strong> → apply the card's filters top to bottom until one is left,
                  skipping a filter that would leave none. Taken patches go on a pile with buttons or
                  a pile without buttons. Then discard the card.
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>Filters</h4>
                <ul className="pw-automa-filter-list">
                  {(['time', 'buttons', 'size', 'neutral'] as const).map((f) => (
                    <li key={f}>
                      <strong>{AUTOMA_FILTER_LABEL[f]}:</strong> {AUTOMA_FILTER_TEXT[f]}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pw-rule-box">
                <h4>Income, deck, 7×7 tile</h4>
                <p>
                  Each time Automa triggers button income it gets the number at the card's bottom
                  right (0–5). When the deck is empty, shuffle all discards (including the 2 from
                  setup) into a new deck. Automa takes the 7×7 tile on reaching its marker space,
                  unless you cover a 7×7 square first; either way the marker is then removed.
                  Leather patches Automa passes go on its pile without buttons (this app's reading:
                  the base rule "first to pass it takes it" still applies).
                </p>
              </div>
              <div className="pw-rule-box">
                <h4>Levels & scoring</h4>
                <table className="pw-automa-level-table">
                  <thead>
                    <tr>
                      <th>Level</th>
                      <th>7×7 marker</th>
                      <th>Scores</th>
                    </tr>
                  </thead>
                  <tbody>
                    {AUTOMA_LEVELS.map((l) => (
                      <tr key={l.level}>
                        <td>
                          {ROMAN[l.level]} {l.name}
                        </td>
                        <td>{l.spacesFromEnd} from end</td>
                        <td>
                          {[
                            '7×7 tile (7)',
                            l.scoresButtons ? 'buttons' : null,
                            l.scoresPatchesWithButtons ? 'patches with buttons' : null,
                            l.scoresButtonsOnPatches ? 'buttons on patches' : null,
                          ]
                            .filter(Boolean)
                            .join(' + ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>You win with more points than Automa; ties go to whoever reached Space 53 first.</p>
              </div>
              <div className="pw-rule-box pw-automa-gallery-box">
                <h4>The 24 Automa cards</h4>
                {[
                  { label: 'Normal deck', cards: AUTOMA_NORMAL_DECK },
                  { label: 'Tactical deck', cards: AUTOMA_TACTICAL_DECK },
                ].map((d) => (
                  <div key={d.label}>
                    <small>{d.label}</small>
                    <div className="pw-automa-gallery">
                      {d.cards.map((c) => (
                        <img
                          key={c.number}
                          src={automaCardFace(c.number)}
                          alt={`Automa card ${c.number}: ${c.buttons} buttons, ${c.filters.map((f) => AUTOMA_FILTER_LABEL[f]).join(' → ') || 'no filters'}, income +${c.income}`}
                          loading="lazy"
                          draggable={false}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                <p className="pw-automa-credit">
                  Patchwork Automa by Lines J. Hutter &amp; Morten Monrad Pedersen (Automa Factory),
                  © 2018 Lookout Games.
                </p>
              </div>
            </div>
          )}

          {tab === 'catalog' && (
            <div className="pw-catalog-grid">
              {PATCH_CATALOG.map((p) => (
                <div key={p.id} className="pw-catalog-item">
                  <div className="pw-catalog-art">
                    <PatchTileArt
                      cells={p.cells}
                      color={p.color}
                      accent={p.accent}
                      pattern={p.pattern}
                      buttonIncome={p.buttonIncome}
                      cellSize={18}
                      showButtons
                    />
                  </div>
                  <div className="pw-catalog-meta">
                    <strong>
                      #{p.index} {p.name}
                    </strong>
                    <span>
                      Cost {p.buttonCost} · Time {p.timeCost} · +{p.buttonIncome} inc ·{' '}
                      {p.cells.length} sq
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
