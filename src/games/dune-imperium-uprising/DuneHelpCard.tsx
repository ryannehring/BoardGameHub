import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, Shield, Sparkles, Swords, Users, X } from 'lucide-react';
import { DIU_CARD_ASSETS, DIU_LEADER_ASSETS, DIU_TOKEN_ASSETS } from './assets';
import {
  BOARD_SPACES,
  BOARD_SPACE_ORDER,
  CARDS,
  CONFLICTS,
  CONTRACTS,
  FACTION_META,
  INTRIGUES,
  LEADERS,
  LEADER_ORDER,
  OBSERVATION_POSTS,
  SPACE_ICON_META,
} from './data';
import { getPlayer, getSwordmasterCost } from './engine';
import { useIsTouch } from '../../hub/useViewport';
import type { BoardSpaceId, DuneUprisingState, LeaderId } from './types';

export type DuneInspectTarget =
  | { kind: 'guide'; tab?: 'rules' | 'uprising' | 'leaders' | 'spaces' | 'cards' }
  | { kind: 'space'; spaceId: BoardSpaceId }
  | { kind: 'card'; defId: string }
  | { kind: 'leader'; leaderId: LeaderId; playerId?: string }
  | { kind: 'conflict'; conflictId: string }
  | { kind: 'intrigue'; defId: string }
  | { kind: 'contract'; contractId: string };

interface DuneHelpCardProps {
  target: DuneInspectTarget;
  state: DuneUprisingState | null;
  /** Why the player cannot use this right now (phone: there is no hover tooltip). */
  note?: string;
  onClose: () => void;
}

export const DuneHelpCard: React.FC<DuneHelpCardProps> = ({ target, state, note, onClose }) => {
  const tapWord = useIsTouch() ? 'tap' : 'click';
  const [tab, setTab] = useState<'rules' | 'uprising' | 'leaders' | 'spaces' | 'cards'>(
    target.kind === 'guide' ? (target.tab ?? 'rules') : 'rules'
  );

  useEffect(() => {
    if (target.kind === 'guide' && target.tab) {
      setTab(target.tab);
    }
  }, [target]);

  return (
    <div
      className="diu-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Dune: Imperium – Uprising Reference"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="diu-help-modal">
        <div className="diu-help-head">
          <div className="diu-help-title-wrap">
            <BookOpen size={18} color="#f5b942" />
            <h3>
              {target.kind === 'guide' && 'Dune: Imperium – Uprising Field Guide'}
              {target.kind === 'space' && BOARD_SPACES[target.spaceId].name}
              {target.kind === 'card' && (CARDS[target.defId]?.name ?? 'Imperium Card')}
              {target.kind === 'leader' && LEADERS[target.leaderId].name}
              {target.kind === 'conflict' && (CONFLICTS[target.conflictId]?.name ?? 'Conflict')}
              {target.kind === 'intrigue' && (INTRIGUES[target.defId]?.name ?? 'Intrigue')}
              {target.kind === 'contract' && (CONTRACTS[target.contractId]?.name ?? 'CHOAM Contract')}
            </h3>
          </div>
          <button
            type="button"
            className="diu-icon-close-btn"
            aria-label="Close Dune Field Guide"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {note && <p className="diu-help-note">{note}</p>}

        {/* === CONTEXTUAL INSPECTOR MODES === */}
        {target.kind === 'space' && (() => {
          const sp = BOARD_SPACES[target.spaceId];
          const icon = SPACE_ICON_META[sp.icon];
          const occupants = state?.occupiedSpaces[sp.id] ?? [];
          const makerBonus =
            sp.id === 'imperial-basin' || sp.id === 'hagga-basin' || sp.id === 'deep-desert'
              ? (state?.makerSpice[sp.id] ?? 0)
              : 0;
          const controllerId =
            sp.id === 'arrakeen' || sp.id === 'spice-refinery' || sp.id === 'imperial-basin'
              ? state?.controlMarkers[sp.id]
              : null;
          const controller = controllerId && state ? getPlayer(state, controllerId) : null;
          const solCost = sp.id === 'swordmaster' && state ? getSwordmasterCost(state) : (sp.cost.solari ?? 0);

          return (
            <div className="diu-help-body">
              <div className="diu-inspect-badges">
                <span className="diu-tag" style={{ borderColor: icon.color, color: icon.color }}>
                  {icon.symbol} {icon.label} Icon
                </span>
                {sp.isCombat && (
                  <span className="diu-tag is-combat">
                    <Swords size={12} /> Combat Space (Deploy Troops)
                  </span>
                )}
                {sp.isMaker && <span className="diu-tag is-spice">Maker Spice (+{makerBonus} Bonus)</span>}
                {sp.minFremenInfluence && (
                  <span className="diu-tag is-fremen">Requires {sp.minFremenInfluence}+ Fremen Influence</span>
                )}
              </div>

              <div className="diu-inspect-box">
                <div className="diu-inspect-row">
                  <strong>Cost:</strong>
                  <span>
                    {solCost === 0 && !sp.cost.spice && !sp.cost.water
                      ? 'Free'
                      : [
                          solCost ? `${solCost} Solari` : '',
                          sp.cost.spice ? `${sp.cost.spice} Spice` : '',
                          sp.cost.water ? `${sp.cost.water} Water` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </span>
                </div>
                <div className="diu-inspect-row">
                  <strong>Effect:</strong>
                  <span>{sp.detailText}</span>
                </div>
                {controller && (
                  <div className="diu-inspect-row">
                    <strong>Controlled By:</strong>
                    <span style={{ color: controller.color, fontWeight: 700 }}>{controller.name}</span>
                  </div>
                )}
              </div>

              <div className="diu-inspect-section">
                <h4>Agents Currently Here ({occupants.length})</h4>
                {occupants.length === 0 ? (
                  <p className="diu-muted">Unoccupied — open for Agent deployment.</p>
                ) : (
                  <div className="diu-chip-list">
                    {occupants.map((pid, idx) => {
                      const p = state ? getPlayer(state, pid) : null;
                      return (
                        <span key={`${pid}-${idx}`} className="diu-player-pill" style={{ borderColor: p?.color }}>
                          <img src={DIU_TOKEN_ASSETS.agent} alt="Agent" className="diu-mini-tok" />
                          {p?.name ?? pid}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="diu-inspect-section">
                <h4>Linked Spy Observation Posts</h4>
                <div className="diu-chip-list">
                  {sp.linkedPosts.map((postId) => {
                    const post = OBSERVATION_POSTS[postId];
                    const spyOwnerId = state?.observationPosts[postId];
                    const spyOwner = spyOwnerId && state ? getPlayer(state, spyOwnerId) : null;
                    return (
                      <div key={postId} className="diu-post-detail">
                        <strong>{post.label}</strong>
                        <span>
                          {spyOwner ? (
                            <>
                              <img src={DIU_TOKEN_ASSETS.spy} alt="Spy" className="diu-mini-tok" />
                              {spyOwner.name}&apos;s Spy (can Infiltrate or Gather Intel)
                            </>
                          ) : (
                            'Open Observation Post'
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'card' && (() => {
          const card = CARDS[target.defId];
          if (!card) return null;
          return (
            <div className="diu-help-body diu-card-inspect-grid">
              <div className="diu-card-inspect-art">
                <img src={DIU_CARD_ASSETS[card.artKey]} alt={card.name} />
              </div>
              <div className="diu-card-inspect-info">
                <div className="diu-inspect-badges">
                  <span className="diu-tag is-gold">Cost: {card.cost} Persuasion</span>
                  <span className="diu-tag">{card.category.toUpperCase()}</span>
                  {card.factions.map((f) => (
                    <span
                      key={f}
                      className="diu-tag"
                      style={{ borderColor: FACTION_META[f].color, color: FACTION_META[f].color }}
                    >
                      {FACTION_META[f].name}
                    </span>
                  ))}
                </div>
                <div className="diu-inspect-box">
                  <div className="diu-inspect-row">
                    <strong>Agent Icons:</strong>
                    <span>
                      {card.agentIcons.length === 0
                        ? 'None (Reveal only)'
                        : card.agentIcons
                            .map((ic) => `${SPACE_ICON_META[ic].symbol} ${SPACE_ICON_META[ic].label}`)
                            .join(' · ')}
                    </span>
                  </div>
                  {card.agentText && (
                    <div className="diu-inspect-row">
                      <strong>Agent Effect:</strong>
                      <span>{card.agentText}</span>
                    </div>
                  )}
                  <div className="diu-inspect-row">
                    <strong>Reveal Box:</strong>
                    <span>
                      {card.revealText ??
                        `${card.revealPersuasion} Persuasion, ${card.revealSwords} Swords`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'leader' && (() => {
          const leader = LEADERS[target.leaderId];
          const p = target.playerId && state ? getPlayer(state, target.playerId) : null;
          return (
            <div className="diu-help-body diu-card-inspect-grid">
              <div className="diu-card-inspect-art">
                <img src={DIU_LEADER_ASSETS[leader.id]} alt={leader.name} />
              </div>
              <div className="diu-card-inspect-info">
                <div className="diu-inspect-badges">
                  <span className="diu-tag" style={{ borderColor: leader.accentColor, color: leader.accentColor }}>
                    {leader.house}
                  </span>
                  <span className="diu-tag">{leader.title}</span>
                  <span className="diu-tag">{leader.difficulty}</span>
                </div>
                <div className="diu-inspect-box">
                  <div className="diu-inspect-row">
                    <strong>Passive — {leader.passiveName}:</strong>
                    <span>{leader.passiveText}</span>
                  </div>
                  <div className="diu-inspect-row">
                    <strong>Signet Ring — {leader.signetName}:</strong>
                    <span>{leader.signetText}</span>
                  </div>
                  {p && leader.id === 'feyd-rautha' && (
                    <div className="diu-inspect-row">
                      <strong>Training Track:</strong>
                      <span>Step {p.feydTrack} / 4</span>
                    </div>
                  )}
                  {p && leader.id === 'lady-jessica' && (
                    <div className="diu-inspect-row">
                      <strong>Other Memories:</strong>
                      <span>
                        {p.jessicaReverendMother
                          ? 'Transformed: Reverend Mother Jessica!'
                          : `${p.jessicaMemories} / 2 Memories`}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'conflict' && (() => {
          const c = CONFLICTS[target.conflictId];
          if (!c) return null;
          return (
            <div className="diu-help-body diu-card-inspect-grid">
              <div className="diu-card-inspect-art">
                <img src={DIU_CARD_ASSETS[c.artKey]} alt={c.name} />
              </div>
              <div className="diu-card-inspect-info">
                <div className="diu-inspect-badges">
                  <span className="diu-tag is-combat">Conflict Stage {c.stage}</span>
                  {c.shieldWallProtected && (
                    <span className="diu-tag is-gold">
                      <Shield size={12} /> Shield Wall Protected
                    </span>
                  )}
                </div>
                <div className="diu-inspect-box">
                  <div className="diu-inspect-row">
                    <strong>1st Place:</strong>
                    <span>{c.first.label}</span>
                  </div>
                  <div className="diu-inspect-row">
                    <strong>2nd Place:</strong>
                    <span>{c.second.label}</span>
                  </div>
                  <div className="diu-inspect-row">
                    <strong>3rd Place (3–4P):</strong>
                    <span>{c.third.label}</span>
                  </div>
                </div>
                <p className="diu-muted">
                  Tied forces drop one reward tier. Having 1+ Sandworm in this Conflict doubles all
                  eligible rewards (including Victory Points)!
                </p>
              </div>
            </div>
          );
        })()}

        {target.kind === 'intrigue' && (() => {
          const def = INTRIGUES[target.defId];
          if (!def) return null;
          return (
            <div className="diu-help-body diu-card-inspect-grid">
              <div className="diu-card-inspect-art">
                <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
              </div>
              <div className="diu-card-inspect-info">
                <div className="diu-inspect-badges">
                  <span className="diu-tag is-gold">{def.timing.toUpperCase()} INTRIGUE</span>
                </div>
                <div className="diu-inspect-box">
                  <p>{def.text}</p>
                </div>
              </div>
            </div>
          );
        })()}

        {target.kind === 'contract' && (() => {
          const c = CONTRACTS[target.contractId];
          if (!c) return null;
          return (
            <div className="diu-help-body">
              <div className="diu-inspect-box">
                <div className="diu-inspect-row">
                  <strong>Fulfillment Condition:</strong>
                  <span>{c.conditionText}</span>
                </div>
                <div className="diu-inspect-row">
                  <strong>Payout Reward:</strong>
                  <span>{c.rewardText}</span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* === TABBED FIELD GUIDE MODE === */}
        {target.kind === 'guide' && (
          <div className="diu-help-body">
            <div className="diu-help-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'rules'}
                className={tab === 'rules' ? 'is-active' : ''}
                onClick={() => setTab('rules')}
              >
                <Compass size={14} /> Core Loop
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'uprising'}
                className={tab === 'uprising' ? 'is-active' : ''}
                onClick={() => setTab('uprising')}
              >
                <Sparkles size={14} /> Uprising Mechanics
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'leaders'}
                className={tab === 'leaders' ? 'is-active' : ''}
                onClick={() => setTab('leaders')}
              >
                <Users size={14} /> 8 Leaders
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'spaces'}
                className={tab === 'spaces' ? 'is-active' : ''}
                onClick={() => setTab('spaces')}
              >
                <Shield size={14} /> 22 Spaces
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'cards'}
                className={tab === 'cards' ? 'is-active' : ''}
                onClick={() => setTab('cards')}
              >
                <BookOpen size={14} /> Cards
              </button>
            </div>

            {tab === 'rules' && (
              <div className="diu-guide-panel">
                <h4>How to Win Arrakis</h4>
                <p>
                  Race to <strong>10 Victory Points</strong> (or hold the highest VP after Round 10).
                  Tiebreakers: Spice → Solari → Water → Garrison Troops.
                </p>
                <ol className="diu-rule-list">
                  <li>
                    <strong>Agent Turns:</strong> Select a card from your hand with a matching Agent
                    Icon and {tapWord} a glowing board space to send an Agent, pay its cost, and claim its
                    rewards. On Combat spaces, deploy up to 2 garrison troops plus newly recruited troops.
                  </li>
                  <li>
                    <strong>Reveal Turn:</strong> When out of Agents (or whenever you choose), {tapWord}{' '}
                    <strong>Reveal Turn</strong> to reveal your remaining hand for{' '}
                    <strong>Persuasion</strong> (to buy Imperium Row cards or <em>The Spice Must Flow</em>{' '}
                    for +1 VP) and <strong>Swords</strong> (to boost Conflict Strength).
                  </li>
                  <li>
                    <strong>Combat Showdown:</strong> After all players reveal, play Combat Intrigues or
                    Pass. Strength = <code>Troops × 2 + Sandworms × 3 + Swords</code>. Top forces claim
                    Conflict rewards!
                  </li>
                  <li>
                    <strong>Makers &amp; Recall:</strong> Unvisited Maker spaces accumulate +1 bonus Spice.
                    Agents return, cards discard, and each player draws 5 fresh cards.
                  </li>
                </ol>
                <h4>Faction Influence &amp; Alliances</h4>
                <p>
                  Reaching <strong>2 Influence</strong> on any Faction track grants <strong>+1 VP</strong>.
                  Reaching <strong>4+ Influence</strong> claims that Faction&apos;s{' '}
                  <strong>Alliance (+1 VP)</strong>—which rivals can steal if they surpass your level!
                </p>
              </div>
            )}

            {tab === 'uprising' && (
              <div className="diu-guide-panel">
                <div className="diu-uprising-grid">
                  <div className="diu-uprising-card">
                    <img src={DIU_TOKEN_ASSETS.spy} alt="Spy" className="diu-guide-tok" />
                    <div>
                      <h5>Spies &amp; Observation Posts</h5>
                      <p>
                        Deploy Spies onto circular Observation Posts linking board spaces. Recall a Spy
                        to <strong>Infiltrate</strong> an occupied space OR to{' '}
                        <strong>Gather Intelligence (+1 Card)</strong> on an open space!
                      </p>
                    </div>
                  </div>
                  <div className="diu-uprising-card">
                    <img src={DIU_TOKEN_ASSETS.sandworm} alt="Sandworm" className="diu-guide-tok" />
                    <div>
                      <h5>Sandworms &amp; Double Rewards</h5>
                      <p>
                        Reach 2+ Fremen Influence and visit <strong>Sietch Tabr</strong> for{' '}
                        <strong>Maker Hooks</strong>. Then summon Sandworms (+3 Strength each) at Hagga
                        Basin or Deep Desert. Having 1+ Sandworm in a Conflict{' '}
                        <strong>DOUBLES all Conflict rewards (including VPs!)</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="diu-uprising-card">
                    <img src={DIU_TOKEN_ASSETS.makerHooks} alt="Maker Hooks" className="diu-guide-tok" />
                    <div>
                      <h5>The Shield Wall</h5>
                      <p>
                        While intact, the Shield Wall prevents Sandworms from entering Conflicts at{' '}
                        <em>Arrakeen, Spice Refinery,</em> and <em>Imperial Basin</em>. Breach it via{' '}
                        <strong>Sietch Tabr</strong>, <em>Family Atomics</em>, or Sabotage Intrigue!
                      </p>
                    </div>
                  </div>
                  <div className="diu-uprising-card">
                    <img src={DIU_TOKEN_ASSETS.solari} alt="Solari" className="diu-guide-tok" />
                    <div>
                      <h5>CHOAM Contracts</h5>
                      <p>
                        Claim public Contracts at <em>Accept Contract</em> or <em>Dutiful Service</em>.
                        Fulfill their target space or harvest objective for instant Solari, Troops,
                        Intrigue, or Victory Points.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'leaders' && (
              <div className="diu-guide-grid">
                {LEADER_ORDER.map((lid) => {
                  const l = LEADERS[lid];
                  return (
                    <div key={lid} className="diu-guide-leader-card">
                      <img src={DIU_LEADER_ASSETS[lid]} alt={l.name} />
                      <div>
                        <strong>{l.name}</strong>
                        <small>{l.house}</small>
                        <p>
                          <em>{l.passiveName}:</em> {l.passiveText}
                        </p>
                        <p>
                          <em>Signet — {l.signetName}:</em> {l.signetText}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'spaces' && (
              <div className="diu-guide-spaces">
                {BOARD_SPACE_ORDER.map((sid) => {
                  const sp = BOARD_SPACES[sid];
                  return (
                    <div key={sid} className="diu-guide-space-row">
                      <span
                        className="diu-space-dot"
                        style={{ background: SPACE_ICON_META[sp.icon].color }}
                      />
                      <strong>{sp.name}</strong>
                      <span>{sp.rewardSummary}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'cards' && (
              <div className="diu-guide-spaces">
                {Object.values(CARDS)
                  .filter((c) => c.category !== 'starter')
                  .map((c) => (
                    <div key={c.id} className="diu-guide-space-row">
                      <span className="diu-tag is-gold">{c.cost}P</span>
                      <strong>{c.name}</strong>
                      <span>
                        {c.agentText ? `Agent: ${c.agentText} | ` : ''}
                        Reveal: {c.revealText ?? `${c.revealPersuasion}P / ${c.revealSwords}Sw`}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
