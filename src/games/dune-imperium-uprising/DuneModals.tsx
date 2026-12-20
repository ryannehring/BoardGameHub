import React from 'react';
import { Eye, Shield, Sparkles, Swords, X } from 'lucide-react';
import { DIU_CARD_ASSETS, DIU_LEADER_ASSETS, DIU_TOKEN_ASSETS } from './assets';
import {
  BOARD_SPACES,
  CARDS,
  CONTRACTS,
  FACTION_META,
  LEADERS,
  OBSERVATION_POSTS,
} from './data';
import { getPlayer, getPlayerConflictStrength } from './engine';
import { useIsTouch } from '../../hub/useViewport';
import type { DuneAction, DuneUprisingState, FactionId, PendingPrompt, PlayerState } from './types';

interface PromptModalProps {
  state: DuneUprisingState;
  prompt: PendingPrompt;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDispatch: (action: DuneAction) => void;
}

export const DunePromptModal: React.FC<PromptModalProps> = ({
  state,
  prompt,
  peekBoard,
  onTogglePeek,
  onDispatch,
}) => {
  const player = getPlayer(state, prompt.playerId);
  const isTouch = useIsTouch();

  if (peekBoard) {
    return (
      <div className="diu-peek-bar" role="status" aria-live="polite">
        <span className="diu-peek-label">
          <Sparkles size={14} color="#f5b942" />
          <strong>
            {prompt.kind === 'place-spy'
              ? `${isTouch ? 'Tap' : 'Click'} any glowing Observation Post on the board to deploy your Spy`
              : 'Peeking at Arrakis Board'}
          </strong>
        </span>
        <button type="button" className="diu-btn is-primary" onClick={onTogglePeek}>
          <Eye size={14} /> Return to Choice <kbd className="diu-kbd">P</kbd>
        </button>
      </div>
    );
  }

  return (
    <div className="diu-modal-backdrop" role="dialog" aria-modal="true" aria-label="Decision Prompt">
      <div className="diu-prompt-card">
        <div className="diu-prompt-head">
          <div>
            <span className="diu-kicker">EXPLICIT AGENCY · {player.name.toUpperCase()}</span>
            <h3>
              {prompt.kind === 'choose-space-option' && prompt.title}
              {prompt.kind === 'signet-choice' && prompt.title}
              {prompt.kind === 'spy-recall' &&
                (prompt.mode === 'infiltrate'
                  ? `Infiltrate ${BOARD_SPACES[prompt.spaceId].name}?`
                  : `Recall Spy at ${OBSERVATION_POSTS[prompt.postId].label}?`)}
              {prompt.kind === 'place-spy' && `Deploy Spy — ${prompt.sourceLabel}`}
              {prompt.kind === 'deploy-troops' && `Deploy Troops — ${BOARD_SPACES[prompt.spaceId].name}`}
              {prompt.kind === 'trash-card' && `Trash a Card — ${prompt.sourceLabel}`}
              {prompt.kind === 'choose-faction-influence' && `Gain Faction Influence — ${prompt.sourceLabel}`}
              {prompt.kind === 'claim-contract' && `Claim CHOAM Contract — ${prompt.sourceLabel}`}
              {prompt.kind === 'jessica-repeat' && `Reverend Mother Jessica — Repeat ${BOARD_SPACES[prompt.spaceId].name}?`}
            </h3>
          </div>
          <button
            type="button"
            className="diu-btn is-ghost"
            onClick={onTogglePeek}
            title="Inspect the Arrakis board (P)"
          >
            <Eye size={14} /> Peek Board <kbd className="diu-kbd">P</kbd>
          </button>
        </div>

        <div className="diu-prompt-body">
          {/* 1. Space Option or Signet Choice */}
          {(prompt.kind === 'choose-space-option' || prompt.kind === 'signet-choice') && (
            <>
              <p className="diu-prompt-sub">{prompt.subtitle}</p>
              <div className="diu-choice-grid">
                {prompt.options.map((opt, idx) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`diu-choice-btn ${opt.disabled ? 'is-disabled' : ''}`}
                    disabled={opt.disabled}
                    onClick={() =>
                      onDispatch({
                        type: 'RESOLVE_PROMPT',
                        playerId: player.id,
                        choiceId: opt.id,
                      })
                    }
                  >
                    <div className="diu-choice-top">
                      <kbd className="diu-kbd">{idx + 1}</kbd>
                      <strong>{opt.label}</strong>
                    </div>
                    <p>{opt.detail}</p>
                    {opt.disabled && opt.disabledReason && (
                      <span className="diu-lock-pill">{opt.disabledReason}</span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* 2. Spy Recall (Infiltrate / Gather Intelligence) */}
          {prompt.kind === 'spy-recall' && (
            <>
              <p className="diu-prompt-sub">
                {prompt.mode === 'infiltrate'
                  ? `${BOARD_SPACES[prompt.spaceId].name} is occupied by a rival Agent. Recall your Spy from ${OBSERVATION_POSTS[prompt.postId].label} to Infiltrate and send your Agent anyway?`
                  : `Your Spy at ${OBSERVATION_POSTS[prompt.postId].label} overlooks ${BOARD_SPACES[prompt.spaceId].name}. Recall them to Gather Intelligence (+1 Card), or keep them posted?`}
              </p>
              <div className="diu-choice-grid">
                {prompt.mode === 'infiltrate' ? (
                  <>
                    <button
                      type="button"
                      className="diu-choice-btn is-accent"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: 'infiltrate',
                        })
                      }
                    >
                      <strong>Recall Spy &amp; Infiltrate {BOARD_SPACES[prompt.spaceId].name}</strong>
                      <p>Return Spy to supply and send your Agent onto the occupied space.</p>
                    </button>
                    <button
                      type="button"
                      className="diu-choice-btn"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: 'cancel',
                        })
                      }
                    >
                      <strong>Cancel Move</strong>
                      <p>Keep your Spy posted and choose a different action.</p>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="diu-choice-btn is-accent"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: 'recall-draw',
                        })
                      }
                    >
                      <strong>Recall Spy → Draw +1 Card</strong>
                      <p>Gather Intelligence as your Agent arrives at {BOARD_SPACES[prompt.spaceId].name}.</p>
                    </button>
                    <button
                      type="button"
                      className="diu-choice-btn"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: 'keep',
                        })
                      }
                    >
                      <strong>Keep Spy Posted</strong>
                      <p>Leave your Spy on {OBSERVATION_POSTS[prompt.postId].label} for future turns.</p>
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {/* 3. Deploy Troops */}
          {prompt.kind === 'deploy-troops' && (
            <>
              <p className="diu-prompt-sub">
                Combat Space! You have <strong>{player.garrison}</strong>{' '}
                {player.garrison === 1 ? 'Troop' : 'Troops'} in garrison and may deploy up to{' '}
                <strong>{prompt.maxFromGarrison}</strong> into the Conflict (2 base + {prompt.recruitedNow}{' '}
                recruited). Current Conflict Strength: <strong>{getPlayerConflictStrength(player)}</strong>.
              </p>
              <div className="diu-deploy-row">
                {Array.from({ length: prompt.maxFromGarrison + 1 }, (_, n) => (
                  <button
                    key={n}
                    type="button"
                    className={`diu-deploy-btn ${n > 0 ? 'is-combat' : ''}`}
                    onClick={() =>
                      onDispatch({
                        type: 'RESOLVE_PROMPT',
                        playerId: player.id,
                        choiceId: String(n),
                        extraValue: n,
                      })
                    }
                  >
                    <div className="diu-deploy-icons">
                      {n === 0 ? (
                        <Shield size={18} />
                      ) : (
                        Array.from({ length: Math.min(n, 4) }, (__, i) => (
                          <img key={i} src={DIU_TOKEN_ASSETS.troop} alt="Troop" className="diu-deploy-tok" />
                        ))
                      )}
                    </div>
                    <strong>{n === 0 ? 'Deploy 0' : `Deploy ${n}`}</strong>
                    <span>{n === 0 ? 'Hold Garrison' : `+${n * 2} Strength`}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* 4. Place Spy */}
          {prompt.kind === 'place-spy' && (
            <>
              <p className="diu-prompt-sub">
                Choose an open Observation Post to deploy your Spy (or {isTouch ? 'tap' : 'click'} <strong>Peek Board</strong> to
                {isTouch ? 'tap' : 'click'} a glowing post directly on Arrakis):
              </p>
              <div className="diu-post-choice-grid">
                {prompt.eligiblePosts.map((postId) => {
                  const post = OBSERVATION_POSTS[postId];
                  return (
                    <button
                      key={postId}
                      type="button"
                      className="diu-choice-btn"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: postId,
                        })
                      }
                    >
                      <strong>{post.label}</strong>
                      <p>Links: {post.linkedSpaces.map((s) => BOARD_SPACES[s].name).join(' · ')}</p>
                    </button>
                  );
                })}
              </div>
              {prompt.optional && (
                <div className="diu-prompt-foot">
                  <button
                    type="button"
                    className="diu-btn"
                    onClick={() =>
                      onDispatch({ type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'skip' })
                    }
                  >
                    Skip Placing Spy
                  </button>
                </div>
              )}
            </>
          )}

          {/* 5. Trash Card */}
          {prompt.kind === 'trash-card' && (
            <>
              <p className="diu-prompt-sub">
                Select a card from your Hand or Discard Pile to permanently remove from your deck
                {prompt.rewardSpice ? ` (and earn +${prompt.rewardSpice} Spice)` : ''}:
              </p>
              <div className="diu-trash-zones">
                {(['hand', 'discard'] as const).map((zone) => {
                  const pile = zone === 'hand' ? player.hand : player.discard;
                  return (
                    <div key={zone} className="diu-trash-col">
                      <h4>{zone === 'hand' ? `Hand (${pile.length})` : `Discard Pile (${pile.length})`}</h4>
                      <div className="diu-trash-list">
                        {pile.length === 0 ? (
                          <span className="diu-muted">Empty</span>
                        ) : (
                          pile.map((inst) => {
                            const def = CARDS[inst.defId]!;
                            return (
                              <button
                                key={inst.uid}
                                type="button"
                                className="diu-trash-item"
                                onClick={() =>
                                  onDispatch({
                                    type: 'RESOLVE_PROMPT',
                                    playerId: player.id,
                                    choiceId: 'trash',
                                    cardUid: inst.uid,
                                    zone,
                                  })
                                }
                              >
                                <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} className="diu-trash-thumb" />
                                <div>
                                  <strong>{def.name}</strong>
                                  <span>{def.revealText ?? 'Starter'}</span>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {prompt.optional && (
                <div className="diu-prompt-foot">
                  <button
                    type="button"
                    className="diu-btn"
                    onClick={() =>
                      onDispatch({ type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'skip' })
                    }
                  >
                    Keep All Cards (Skip)
                  </button>
                </div>
              )}
            </>
          )}

          {/* 6. Choose Faction Influence */}
          {prompt.kind === 'choose-faction-influence' && (
            <>
              <p className="diu-prompt-sub">
                Choose a Faction to gain <strong>+{prompt.amount} Influence</strong>
                {prompt.costSolari ? ` (Costs ${prompt.costSolari} Solari)` : ''}:
              </p>
              <div className="diu-choice-grid">
                {(['emperor', 'guild', 'bene-gesserit', 'fremen'] as FactionId[]).map((f) => {
                  const meta = FACTION_META[f];
                  const cur = player.influence[f];
                  const maxed = cur >= 6;
                  return (
                    <button
                      key={f}
                      type="button"
                      className={`diu-choice-btn ${maxed ? 'is-disabled' : ''}`}
                      disabled={maxed}
                      style={{ borderColor: meta.color }}
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: f,
                        })
                      }
                    >
                      <strong style={{ color: meta.color }}>{meta.name}</strong>
                      <p>
                        Current: {cur} / 6
                        {cur === 1 ? ' → +1 VP Milestone!' : ''}
                        {cur === 3 ? ' → Claim Alliance (+1 VP)!' : ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* 7. Claim CHOAM Contract */}
          {prompt.kind === 'claim-contract' && (
            <>
              <p className="diu-prompt-sub">Select a CHOAM Contract to add to your holdings:</p>
              <div className="diu-choice-grid">
                {prompt.contractIds.map((cId) => {
                  const c = CONTRACTS[cId]!;
                  return (
                    <button
                      key={cId}
                      type="button"
                      className="diu-choice-btn is-accent"
                      onClick={() =>
                        onDispatch({
                          type: 'RESOLVE_PROMPT',
                          playerId: player.id,
                          choiceId: cId,
                        })
                      }
                    >
                      <strong>{c.name}</strong>
                      <p>Objective: {c.conditionText}</p>
                      <span className="diu-tag is-gold">Reward: {c.rewardText}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* 8. Reverend Mother Jessica Repeat */}
          {prompt.kind === 'jessica-repeat' && (
            <>
              <p className="diu-prompt-sub">
                Spend <strong>1 Water</strong> to repeat the rewards of{' '}
                <strong>{BOARD_SPACES[prompt.spaceId].name}</strong>?
              </p>
              <div className="diu-choice-grid">
                <button
                  type="button"
                  className="diu-choice-btn is-accent"
                  onClick={() =>
                    onDispatch({ type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'repeat' })
                  }
                >
                  <strong>Pay 1 Water → Repeat {BOARD_SPACES[prompt.spaceId].name}</strong>
                  <p>Trigger its space rewards a second time this turn.</p>
                </button>
                <button
                  type="button"
                  className="diu-choice-btn"
                  onClick={() =>
                    onDispatch({ type: 'RESOLVE_PROMPT', playerId: player.id, choiceId: 'skip' })
                  }
                >
                  <strong>Save Water (Skip)</strong>
                  <p>Keep your Water and continue normally.</p>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface RivalInspectorModalProps {
  player: PlayerState;
  state: DuneUprisingState;
  onInspectLeader?: () => void;
  onClose: () => void;
}

export const RivalInspectorModal: React.FC<RivalInspectorModalProps> = ({
  player,
  state,
  onInspectLeader,
  onClose,
}) => {
  const leader = LEADERS[player.leaderId];
  const alliances = (Object.entries(state.alliances) as Array<[FactionId, string | null]>)
    .filter(([, owner]) => owner === player.id)
    .map(([f]) => FACTION_META[f].name);

  return (
    <div
      className="diu-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${player.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="diu-help-modal">
        <div className="diu-help-head">
          <div className="diu-help-title-wrap">
            <img src={DIU_LEADER_ASSETS[leader.id]} alt={leader.name} className="diu-rival-avatar" />
            <div>
              <h3>
                {player.name} — {leader.name}
              </h3>
              <span className="diu-muted">
                {leader.house} · {player.vp} VP · Conflict Strength {getPlayerConflictStrength(player)}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="diu-icon-close-btn"
            aria-label={`Close ${player.name} Inspector`}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="diu-help-body">
          <div className="diu-inspect-badges">
            <span className="diu-tag is-spice">Spice: {player.spice}</span>
            <span className="diu-tag is-gold">Solari: {player.solari}</span>
            <span className="diu-tag is-water">Water: {player.water}</span>
            <span className="diu-tag is-combat">
              <Swords size={12} /> Garrison: {player.garrison} · Conflict: {player.conflictTroops}T /{' '}
              {player.conflictSandworms}W
            </span>
            <span className="diu-tag">
              Agents: {player.agentsAvailable}/{player.agentsTotal} · Spies: {player.spiesAvailable}/3
            </span>
            {player.hasMakerHooks && <span className="diu-tag is-fremen">Maker Hooks</span>}
            {player.hasHighCouncil && <span className="diu-tag is-gold">High Council</span>}
            {alliances.length > 0 && (
              <span className="diu-tag is-accent">Alliances: {alliances.join(', ')}</span>
            )}
          </div>

          {onInspectLeader && (
            <button type="button" className="diu-btn diu-ph-leader-link" onClick={onInspectLeader}>
              {leader.name}&apos;s abilities
            </button>
          )}

          <div className="diu-inspect-box">
            <div className="diu-inspect-row">
              <strong>Faction Influence:</strong>
              <span>
                Emperor {player.influence.emperor} · Guild {player.influence.guild} · Bene Gesserit{' '}
                {player.influence['bene-gesserit']} · Fremen {player.influence.fremen}
              </span>
            </div>
            <div className="diu-inspect-row">
              <strong>Card Zones:</strong>
              <span>
                Hand: {player.hand.length} · Deck: {player.deck.length} · Play Area:{' '}
                {player.playArea.length} · Discard: {player.discard.length} · Intrigues:{' '}
                {player.intrigues.length}
              </span>
            </div>
          </div>

          {player.contracts.length > 0 && (
            <div className="diu-inspect-section">
              <h4>Active CHOAM Contracts ({player.contracts.length})</h4>
              <div className="diu-chip-list">
                {player.contracts.map((cId) => {
                  const c = CONTRACTS[cId];
                  return (
                    <div key={cId} className="diu-post-detail">
                      <strong>{c?.name}</strong>
                      <span>
                        {c?.conditionText} → {c?.rewardText}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="diu-inspect-section">
            <h4>Public Discard Pile ({player.discard.length})</h4>
            {player.discard.length === 0 ? (
              <p className="diu-muted">Discard pile is empty.</p>
            ) : (
              <div className="diu-discard-grid">
                {player.discard.map((inst) => {
                  const def = CARDS[inst.defId];
                  if (!def) return null;
                  return (
                    <div key={inst.uid} className="diu-discard-chip">
                      <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
                      <span>{def.name}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface PileViewerModalProps {
  title: string;
  subtitle: string;
  cards: Array<{ uid: string; defId: string }>;
  sortAlphabetical?: boolean;
  onInspectCard: (defId: string) => void;
  onClose: () => void;
}

export const DunePileViewerModal: React.FC<PileViewerModalProps> = ({
  title,
  subtitle,
  cards,
  sortAlphabetical = false,
  onInspectCard,
  onClose,
}) => {
  const ordered = sortAlphabetical
    ? [...cards].sort((a, b) => (CARDS[a.defId]?.name ?? '').localeCompare(CARDS[b.defId]?.name ?? ''))
    : cards;

  return (
    <div
      className="diu-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="diu-help-modal">
        <div className="diu-help-head">
          <div>
            <span className="diu-kicker">CARD ZONE VIEWER</span>
            <h3>
              {title} ({cards.length})
            </h3>
          </div>
          <button
            type="button"
            className="diu-icon-close-btn"
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
        <div className="diu-help-body">
          <p className="diu-prompt-sub">{subtitle}</p>
          {ordered.length === 0 ? (
            <p className="diu-muted">No cards in this zone right now.</p>
          ) : (
            <div className="diu-pile-grid">
              {ordered.map((inst) => {
                const def = CARDS[inst.defId];
                if (!def) return null;
                return (
                  <button
                    key={inst.uid}
                    type="button"
                    className="diu-pile-card-btn"
                    onClick={() => onInspectCard(def.id)}
                  >
                    <div className="diu-pile-card-art">
                      <img src={DIU_CARD_ASSETS[def.artKey]} alt={def.name} />
                    </div>
                    <div className="diu-pile-card-meta">
                      <strong>{def.name}</strong>
                      <span>{def.revealText ?? `+${def.revealPersuasion}P / +${def.revealSwords}Sw`}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
