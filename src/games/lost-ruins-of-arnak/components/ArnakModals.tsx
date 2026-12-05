import React, { useState } from 'react';
import {
  BONUS_BACK_URL,
  CARD_BACK_URL,
  FEAR_TILE_URL,
  PLAYER_COLOR_HEX,
  RIVAL_BACK_URL,
  RIVAL_BOARD_URL,
  RULEBOOK_URL,
  assistantUrl,
  bonusUrl,
  cardImageUrl,
  guardianUrl,
  rivalTileUrl,
} from '../assets';
import { cardDef } from '../data/cards';
import {
  BONUS_EFFECT,
  IDOL_SLOT_OPTIONS,
  RESEARCH_ROWS,
  RESEARCH_SPACES,
  TEMPLE_STACKS,
  rivalTile,
} from '../data/board';
import {
  assistantDef,
  canAfford,
  cardPrice,
  describeBag,
  discountBag,
  guardianDef,
  pendingSummary,
  researchOptions,
  scorePlayer,
  scoreRival,
  templeTileCost,
} from '../engine/arnakEngine';
import type { AnswerValue, ArnakAction, ArnakState, Pending, PlayerState } from '../types';
import { TravelChip } from './ArnakPieces';

// ---------------------------------------------------------------- Pending Decision Panel

export const PendingDecisionPanel: React.FC<{
  state: ArnakState;
  player: PlayerState;
  onAnswer: (val: AnswerValue) => void;
  onOpenPayModal: (icons: typeof state.turn.pool) => void;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, player, onAnswer, onOpenPayModal, onHover }) => {
  const pend = state.pending;
  const [discountIdx, setDiscountIdx] = useState(0);
  if (!pend) return null;

  const summary = pendingSummary(pend);

  return (
    <div className="arnak-panel arnak-decision">
      <h3>Action Required</h3>
      <p style={{ margin: '0 0 10px', fontSize: 13.5, fontWeight: 600 }}>{summary}</p>

      {pend.type === 'option' && (
        <div className="arnak-option-list">
          {pend.options.map((opt, idx) => {
            const already = (pend.picked ?? []).includes(idx);
            return (
              <button
                key={idx}
                type="button"
                className="arnak-btn primary"
                disabled={opt.disabled || already}
                onClick={() => onAnswer({ kind: 'option', index: idx })}
              >
                {already ? `✓ ${opt.label}` : opt.label}
              </button>
            );
          })}
          {pend.skippable && (
            <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
              Skip
            </button>
          )}
        </div>
      )}

      {pend.type === 'artifactEffect' && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <img
            src={cardImageUrl(pend.card.id)}
            alt={cardDef(pend.card.id).name}
            style={{ width: 78, borderRadius: 6, boxShadow: '0 4px 10px rgba(0,0,0,.4)' }}
            onMouseEnter={() => onHover(cardImageUrl(pend.card.id), cardDef(pend.card.id).text)}
            onMouseLeave={() => onHover(null)}
          />
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontSize: 12.5, marginBottom: 8 }}>{cardDef(pend.card.id).text}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="arnak-btn primary" onClick={() => onAnswer({ kind: 'option', index: 0 })}>
                Use Effect Now (Free)
              </button>
              <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
                Skip Effect
              </button>
            </div>
          </div>
        </div>
      )}

      {pend.type === 'selectCard' && (
        <div>
          {pend.from.includes('drawn') && pend.drawn && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              {pend.drawn.map((c) => (
                <div
                  key={c.uid}
                  className="arnak-pay-card"
                  onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                  onMouseEnter={() => onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)}
                  onMouseLeave={() => onHover(null)}
                >
                  <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                </div>
              ))}
            </div>
          )}
          {(pend.from.includes('hand') || pend.from.includes('play')) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
              {pend.from.includes('hand') && player.hand.length > 0 && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, marginBottom: 4 }}>From Hand:</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {player.hand.map((c) => (
                      <div
                        key={c.uid}
                        className="arnak-pay-card"
                        style={{ width: 68 }}
                        onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                        onMouseEnter={() => onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)}
                        onMouseLeave={() => onHover(null)}
                      >
                        <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {pend.from.includes('play') && player.play.length > 0 && (
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, marginBottom: 4 }}>From Play Area:</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {player.play.map((c) => (
                      <div
                        key={c.uid}
                        className="arnak-pay-card"
                        style={{ width: 68 }}
                        onClick={() => onAnswer({ kind: 'card', uid: c.uid })}
                        onMouseEnter={() => onHover(cardImageUrl(c.id, player.color), cardDef(c.id).name)}
                        onMouseLeave={() => onHover(null)}
                      >
                        <img src={cardImageUrl(c.id, player.color)} alt={cardDef(c.id).name} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {pend.allowFearTile && player.fearTiles > 0 && (
                <button type="button" className="arnak-btn small teal" onClick={() => onAnswer({ kind: 'fearTile' })}>
                  <img src={FEAR_TILE_URL} alt="Fear tile" style={{ width: 16, height: 16 }} /> Exile a Fear Tile (−2 VP)
                </button>
              )}
            </div>
          )}
          {pend.optional && (
            <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
              {pend.purpose === 'topReturn' ? 'Do Not Return Any (Use Up All)' : 'Skip'}
            </button>
          )}
        </div>
      )}

      {pend.type === 'buy' && (
        <div>
          <div style={{ fontSize: 12.5, marginBottom: 8 }}>
            Click a highlighted card in the Card Row on the board{pend.topCard ? ' or pick the revealed top deck card below' : ''}.
          </div>
          {pend.topCard && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <img
                src={cardImageUrl(pend.topCard)}
                alt={cardDef(pend.topCard).name}
                style={{ width: 76, borderRadius: 6, cursor: 'pointer' }}
                onMouseEnter={() => onHover(cardImageUrl(pend.topCard!), `Top of deck: ${cardDef(pend.topCard!).name}`)}
                onMouseLeave={() => onHover(null)}
                onClick={() => onAnswer({ kind: 'buy', slot: 'top' })}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>Top of Deck: {cardDef(pend.topCard).name}</div>
                <div style={{ fontSize: 12, marginBottom: 6 }}>
                  Cost after discount: {describeBag(cardPrice(pend.topCard, pend.discount))}
                </div>
                <button
                  type="button"
                  className="arnak-btn small primary"
                  disabled={!pend.free && !canAfford(player, cardPrice(pend.topCard, pend.discount))}
                  onClick={() => onAnswer({ kind: 'buy', slot: 'top' })}
                >
                  Buy Top Card
                </button>
              </div>
            </div>
          )}
          <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
            Skip Buying
          </button>
        </div>
      )}

      {pend.type === 'research' && (
        <div>
          {pend.discounts.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800 }}>Choose discount:</span>
              {pend.discounts.map((d, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`arnak-btn small ${discountIdx === idx ? 'teal' : ''}`}
                  onClick={() => setDiscountIdx(idx)}
                >
                  −{describeBag(d)}
                </button>
              ))}
            </div>
          )}
          <div className="arnak-option-list" style={{ marginBottom: 8 }}>
            {researchOptions(state, player, pend.token).map((o) => {
              const disc = pend.discounts[discountIdx];
              const cost = pend.free ? {} : discountBag(o.cost, disc);
              const ok = canAfford(player, cost);
              return (
                <button
                  key={`${o.token}-${o.dest}`}
                  type="button"
                  className="arnak-btn primary"
                  disabled={!ok}
                  onClick={() => onAnswer({ kind: 'research', token: o.token, dest: o.dest, discount: discountIdx })}
                >
                  {o.token === 'glass' ? '🔍 Glass' : '📓 Notebook'} → {o.dest} ({Object.keys(cost).length ? describeBag(cost) : 'Free'})
                </button>
              );
            })}
            {pend.token !== 'book' && player.glass === 'temple' &&
              TEMPLE_STACKS.map((st, idx) => {
                if (state.board.templeStacks[idx] <= 0) return null;
                const cost = discountBag(templeTileCost(idx), pend.discounts[discountIdx]);
                const ok = canAfford(player, cost);
                return (
                  <button
                    key={`t-${idx}`}
                    type="button"
                    className="arnak-btn teal"
                    disabled={!ok}
                    onClick={() => onAnswer({ kind: 'temple', stack: idx, discount: discountIdx })}
                  >
                    🏛️ {st.points}-pt Temple Tile ({describeBag(cost)})
                  </button>
                );
              })}
          </div>
          <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
            Skip Research
          </button>
        </div>
      )}

      {pend.type === 'lostTempleBonus' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {state.board.lostTempleBonus.map((b, idx) => (
            <button
              key={idx}
              type="button"
              className="arnak-btn"
              style={{ flexDirection: 'column', padding: 8 }}
              onClick={() => onAnswer({ kind: 'bonus', index: idx })}
            >
              <img src={bonusUrl(b)} alt={b} style={{ width: 46, height: 46, borderRadius: 6 }} />
              <span style={{ fontSize: 11.5 }}>{BONUS_EFFECT[b].text}</span>
            </button>
          ))}
        </div>
      )}

      {pend.type === 'pickAssistant' && (
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            {state.board.assistantStacks.map((stack, idx) => {
              const topId = stack[0];
              if (!topId) return null;
              const def = assistantDef(topId);
              const showGold = pend.purpose === 'goldEffect';
              return (
                <button
                  key={idx}
                  type="button"
                  className="arnak-btn"
                  style={{ flexDirection: 'column', padding: 6 }}
                  onClick={() => onAnswer({ kind: 'assistant', index: idx })}
                  onMouseEnter={() => onHover(assistantUrl(topId, showGold), `${def.name} (${stack.length} in stack)`)}
                  onMouseLeave={() => onHover(null)}
                >
                  <img src={assistantUrl(topId, showGold)} alt={def.name} style={{ width: 68, borderRadius: 6 }} />
                  <span style={{ fontSize: 11.5 }}>{def.name}</span>
                </button>
              );
            })}
          </div>
          {pend.purpose !== 'gain' && (
            <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
              Skip
            </button>
          )}
        </div>
      )}

      {pend.type === 'pickOwnAssistant' && (
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            {player.assistants.map((a, idx) => {
              const def = assistantDef(a.id);
              const disabled =
                (pend.purpose === 'upgrade' && a.gold) ||
                (pend.purpose === 'refresh' && !a.exhausted);
              return (
                <button
                  key={idx}
                  type="button"
                  className="arnak-btn"
                  disabled={disabled}
                  style={{ flexDirection: 'column', padding: 6 }}
                  onClick={() => onAnswer({ kind: 'assistant', index: idx })}
                >
                  <img src={assistantUrl(a.id, a.gold)} alt={def.name} style={{ width: 64, borderRadius: 6 }} />
                  <span style={{ fontSize: 11.5 }}>{def.name}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
            Skip
          </button>
        </div>
      )}

      {pend.type === 'idolSlotEffect' && (
        <div className="arnak-option-list">
          {IDOL_SLOT_OPTIONS.map((opt, idx) => (
            <button key={idx} type="button" className="arnak-btn primary" onClick={() => onAnswer({ kind: 'option', index: idx })}>
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {pend.type === 'payTravel' && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {pend.icons.map((ic, i) => (
            <TravelChip key={i} icon={ic} />
          ))}
          <button type="button" className="arnak-btn primary" onClick={() => onOpenPayModal(pend.icons)}>
            Pay Travel Cost
          </button>
          <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
            Skip
          </button>
        </div>
      )}

      {(pend.type === 'arch' ||
        pend.type === 'freeDigL0' ||
        pend.type === 'overcome' ||
        pend.type === 'activate' ||
        pend.type === 'moveGuardian' ||
        pend.type === 'relocate') && (
        <div>
          <p style={{ margin: '0 0 8px', fontSize: 12.5 }}>
            Click a highlighted spot on the main board to complete this effect.
          </p>
          <button type="button" className="arnak-btn" onClick={() => onAnswer({ kind: 'skip' })}>
            Skip Effect
          </button>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- Supply Assistants Box

export const SupplyAssistantsBox: React.FC<{
  state: ArnakState;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, onHover }) => (
  <div className="arnak-dark-panel" style={{ padding: '8px 10px' }}>
    <div className="arnak-section-title">Supply Board — Assistants</div>
    <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
      {state.board.assistantStacks.map((stack, i) => {
        const top = stack[0];
        if (!top) {
          return (
            <div
              key={i}
              style={{
                flex: 1,
                minHeight: 74,
                borderRadius: 6,
                border: '1px dashed rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 11,
                opacity: 0.5,
              }}
            >
              Empty
            </div>
          );
        }
        const def = assistantDef(top);
        return (
          <div
            key={i}
            style={{ flex: 1, textAlign: 'center', position: 'relative' }}
            onMouseEnter={() => onHover(assistantUrl(top, false), `${def.name} (Silver) — ${def.silver.labels.join(' / ')} | Gold: ${def.gold.labels.join(' / ')}`)}
            onMouseLeave={() => onHover(null)}
          >
            <img src={assistantUrl(top, false)} alt={def.name} style={{ width: '100%', maxWidth: 74, borderRadius: 6, display: 'block', margin: '0 auto' }} />
            <span style={{ fontSize: 10.5, opacity: 0.85 }}>{def.name} ({stack.length})</span>
          </div>
        );
      })}
    </div>
  </div>
);

// ---------------------------------------------------------------- Solo Rival Panel

export const RivalPanel: React.FC<{
  state: ArnakState;
  onHover: (img: string | null, caption?: string) => void;
}> = ({ state, onHover }) => {
  const r = state.rival;
  if (!r) return null;
  const sc = scoreRival(state);
  const lastDef = r.lastAction ? rivalTile(r.lastAction) : null;
  return (
    <div className="arnak-dark-panel" style={{ padding: '8px 10px' }}>
      <div className="arnak-section-title" style={{ justifyContent: 'space-between' }}>
        <span>Solo Rival (Diff {r.difficulty})</span>
        {sc && <span style={{ color: '#fff' }}>{sc.total} VP</span>}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ position: 'relative', width: 46 }}>
            <img src={RIVAL_BACK_URL} alt="Rival stack" style={{ width: '100%', borderRadius: 5, opacity: r.stack.length ? 1 : 0.3 }} />
            <span className="ab-count" style={{ left: '50%', top: '85%' }}>{r.stack.length}</span>
          </div>
          {r.lastAction && (
            <img
              src={rivalTileUrl(r.lastAction)}
              alt={lastDef?.text || 'Rival action'}
              style={{ width: 46, borderRadius: 5 }}
              onMouseEnter={() => onHover(rivalTileUrl(r.lastAction!), lastDef?.text)}
              onMouseLeave={() => onHover(null)}
            />
          )}
        </div>
        <div style={{ fontSize: 11.5, lineHeight: 1.4, flex: 1 }}>
          <div>Glass: <strong>{r.glass}</strong> • Cards: <strong>{r.cards.length}</strong></div>
          <div>Idols: <strong>{r.idolsUnique.length + r.idolsDupes}</strong> • Guardians: <strong>{r.guardians.length}</strong></div>
          {lastDef && <div style={{ color: '#e8c170', marginTop: 2 }}>{lastDef.text}</div>}
        </div>
      </div>
      <img src={RIVAL_BOARD_URL} alt="Rival camp" style={{ width: '100%', borderRadius: 6, marginTop: 6, opacity: 0.85 }} />
    </div>
  );
};

// ---------------------------------------------------------------- Final Score Modal

export const ScoreModal: React.FC<{
  state: ArnakState;
  onNewGame: () => void;
  onBackHome: () => void;
}> = ({ state, onNewGame, onBackHome }) => {
  const scores = state.finalScores ?? state.players.map((p) => scorePlayer(p));
  const rivalSc = state.rivalScore ?? scoreRival(state);
  const soloWon = rivalSc ? scores[0].total > rivalSc.total : false;
  const soloTie = rivalSc ? scores[0].total === rivalSc.total : false;

  return (
    <div className="arnak-modal-backdrop">
      <div className="arnak-modal arnak-panel">
        <h2>Expedition Complete — Final Scoring</h2>
        <p style={{ margin: '0 0 12px', fontSize: 14 }}>
          {rivalSc
            ? soloWon
              ? `Victory! ${state.players[0].name} outscored the Rival Expedition (${scores[0].total} to ${rivalSc.total}).`
              : soloTie
              ? `Tie game (${scores[0].total} points each)!`
              : `The Rival Expedition prevails (${rivalSc.total} to ${scores[0].total}).`
            : state.winners.length === 1
            ? `🏆 ${state.players[state.winners[0]].name} leads the most successful expedition with ${scores[state.winners[0]].total} points!`
            : `🏆 Tie between ${state.winners.map((i) => state.players[i].name).join(' & ')}!`}
        </p>

        <table className="arnak-score-table">
          <thead>
            <tr>
              <th>Expedition</th>
              <th>Research</th>
              <th>Temple</th>
              <th>Idols</th>
              <th>Guardians</th>
              <th>Cards</th>
              <th>Fear</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {state.players.map((p, i) => {
              const s = scores[i];
              const isWin = state.winners.includes(i) && (!rivalSc || soloWon || soloTie);
              return (
                <tr key={p.id} className={isWin ? 'winner' : ''}>
                  <td>
                    <span className="arnak-dot" style={{ background: PLAYER_COLOR_HEX[p.color], display: 'inline-block', verticalAlign: 'middle', marginRight: 6 }} />
                    {p.name}
                  </td>
                  <td>{s.research}</td>
                  <td>{s.temple}</td>
                  <td>{s.idols}</td>
                  <td>{s.guardians}</td>
                  <td>{s.cards}</td>
                  <td>{s.fear}</td>
                  <td><strong>{s.total}</strong></td>
                </tr>
              );
            })}
            {rivalSc && (
              <tr className={!soloWon && !soloTie ? 'winner' : ''}>
                <td>Rival Expedition</td>
                <td>{rivalSc.research}</td>
                <td>{rivalSc.temple}</td>
                <td>{rivalSc.idols}</td>
                <td>{rivalSc.guardians}</td>
                <td>{rivalSc.cards}</td>
                <td>0</td>
                <td><strong>{rivalSc.total}</strong></td>
              </tr>
            )}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <button type="button" className="arnak-btn" onClick={onBackHome}>Back to Hub</button>
          <button type="button" className="arnak-btn primary" onClick={onNewGame}>New Expedition</button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Rules & Reference Modal

export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="arnak-modal-backdrop" onClick={onClose}>
    <div className="arnak-modal arnak-panel" onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Lost Ruins of Arnak — Quick Guide</h2>
        <a href={RULEBOOK_URL} target="_blank" rel="noreferrer" className="arnak-btn small teal" style={{ textDecoration: 'none' }}>
          Open Official Rulebook (PDF)
        </a>
      </div>
      <div style={{ fontSize: 13.5, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <strong>5 Rounds • 1 Main Action + Unlimited Free Actions (⚡) per turn:</strong>
          <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
            <li><strong>Dig at a Site:</strong> Pay the travel cost (cards, boons, or 2 coins for a plane) to place an archaeologist on an open discovered site space and gain its effect.</li>
            <li><strong>Discover a New Site:</strong> Pay 3 compasses (Level 1) or 6 compasses (Level 2) + the travel cost. Gain the Idol(s) (+3 VP each), reveal a new Site tile &amp; gain its effect, and awaken a Guardian.</li>
            <li><strong>Overcome a Guardian:</strong> On a site where you have an archaeologist, pay the Guardian's depicted cost. Worth 5 VP + a one-time Boon! (Returning from a guarded site at round end gives a −1 VP Fear card.)</li>
            <li><strong>Buy a Card:</strong> Items (right of Moon Staff) cost Coins and go to the <em>bottom of your deck</em>. Artifacts (left of Moon Staff) cost Compasses, go into your <em>play area</em>, and trigger their effect once for free!</li>
            <li><strong>Play a Card:</strong> Play from hand for its effect (Artifacts played from hand cost 1 Tablet). Free actions (⚡) don't use your main action.</li>
            <li><strong>Research:</strong> Pay bridge resources to advance your Magnifying Glass (🔍) or Notebook (📓) up the Bird Temple track. Notebook cannot climb higher than your Glass. Reaching the top unlocks Temple Tiles (2 / 6 / 11 VP).</li>
            <li><strong>Pass:</strong> End your participation for the round once you have no more main actions you wish to take.</li>
          </ul>
        </div>
        <div>
          <strong>Travel Hierarchy:</strong> 🥾 Boot is covered by anything (🥾, 🚙, ⛴️, ✈️). 🚙 Car and ⛴️ Ship cannot substitute for each other, but ✈️ Plane covers any icon (and you can always spend 2 Coins to hire a ✈️ Plane).
        </div>
        <div>
          <strong>Research Row Rewards (Bird Temple):</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 4, marginTop: 4, fontSize: 12 }}>
            {RESEARCH_ROWS.slice(1).map((r) => (
              <div key={r.row} style={{ background: 'rgba(0,0,0,0.06)', padding: '3px 6px', borderRadius: 5 }}>
                <strong>Row {r.row}:</strong> 🔍 {r.glassText} ({r.glassPoints}p) • 📓 {r.bookText} ({r.bookPoints}p)
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
        <button type="button" className="arnak-btn primary" onClick={onClose}>Got It</button>
      </div>
    </div>
  </div>
);

export { BONUS_BACK_URL, CARD_BACK_URL, RESEARCH_SPACES, guardianDef };
export type { Pending };
