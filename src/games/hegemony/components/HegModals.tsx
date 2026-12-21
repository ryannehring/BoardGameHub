import React from 'react';
import { createPortal } from 'react-dom';
import { Trophy, Vote, X } from 'lucide-react';
import { HEGEMONY_CUTOUT_ASSETS } from '../cutoutAssets';
import { POLICY_DEFS, ROLE_META } from '../data';
import {
  forceResolveElection,
  getElectionTally,
  performBasicAction,
  submitElectionVote,
} from '../engine';
import type {
  CompanyInstance,
  HegemonyCard,
  HegemonyPlayer,
  HegemonyState,
  RoleId,
} from '../types';

export interface HegModalsProps {
  gameState: HegemonyState;
  activeRole: RoleId;
  viewedRole: RoleId;
  viewedPlayer: HegemonyPlayer;
  selectedCard: HegemonyCard | null;
  sellTarget: CompanyInstance | null;
  setSellUid: (uid: string | null) => void;
  sellPeek: boolean;
  setSellPeek: (v: boolean) => void;
  pileModal: 'deck' | 'discard' | null;
  setPileModal: (m: 'deck' | 'discard' | null) => void;
  myLanRole: RoleId | null;
  lanRoomId: string | null;
  voteStance: 'favor' | 'against';
  setVoteStance: (s: 'favor' | 'against') => void;
  voteInfBid: number;
  setVoteInfBid: (n: number) => void;
  mutateShared: (fn: (s: HegemonyState) => HegemonyState) => void;
  handleResetToSetup: () => void;
  onBackHome: () => void;
}

export const HegModals: React.FC<HegModalsProps> = ({
  gameState,
  activeRole,
  viewedRole,
  viewedPlayer,
  selectedCard,
  sellTarget,
  setSellUid,
  sellPeek,
  setSellPeek,
  pileModal,
  setPileModal,
  myLanRole,
  lanRoomId,
  voteStance,
  setVoteStance,
  voteInfBid,
  setVoteInfBid,
  mutateShared,
  handleResetToSetup,
  onBackHome,
}) => {
  const viewedRoleMeta = ROLE_META[viewedRole];

  return (
    <>
      {/* SELL A COMPANY: confirm before the sale (a basic action that puts workers out of work) */}
      {sellTarget && selectedCard && (() => {
        const co = sellTarget;
        const card = selectedCard;
        const jobs = co.workers.length + (co.bonusWorker ? 1 : 0);
        const jobsText = co.automated
          ? 'It runs without workers, so nobody loses a job.'
          : jobs === 0
          ? 'Nobody works there yet, so nobody loses a job.'
          : jobs === 1
          ? '1 worker loses their job and becomes unemployed.'
          : `${jobs} workers lose their jobs and become unemployed.`;
        const close = () => {
          setSellPeek(false);
          setSellUid(null);
        };
        const node = sellPeek ? (
          <div className="heg-peek-bar">
            <span>Sell {co.name}?</span>
            <button type="button" className="heg-btn heg-btn-gold" autoFocus onClick={() => setSellPeek(false)}>
              Return to Choice (P)
            </button>
          </div>
        ) : (
          <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Sell ${co.name}?`} onClick={close}>
            <div className="heg-modal-card heg-sell-card" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.1em', color: '#e8c170' }}>
                    SELL A COMPANY · BASIC ACTION
                  </div>
                  <strong className="font-display" style={{ fontSize: 19, color: '#fde68a' }}>
                    Sell {co.name}?
                  </strong>
                </div>
                <button type="button" className="heg-btn" aria-label="Close sell confirmation" onClick={close}>
                  <X size={15} />
                </button>
              </div>
              <div className="heg-sell-body">
                <img src={co.image} alt="" />
                <ul>
                  <li>
                    You get <strong>{co.cost}₻</strong>
                    {activeRole === 'capitalist' ? ' in Capital' : ''}.
                  </li>
                  <li>{jobsText}</li>
                  <li>
                    You discard <strong>{card.title}</strong> from your hand.
                  </li>
                </ul>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 14 }}>
                <button type="button" className="heg-btn" onClick={() => setSellPeek(true)}>
                  Peek Board (P)
                </button>
                <span style={{ display: 'inline-flex', gap: 8 }}>
                  <button type="button" className="heg-btn" autoFocus onClick={close}>
                    Keep {co.name}
                  </button>
                  <button
                    type="button"
                    className="heg-btn heg-btn-gold"
                    onClick={() => {
                      mutateShared((s) =>
                        performBasicAction(s, activeRole, card.id, { kind: 'sell_company', companyUid: co.uid })
                      );
                      close();
                    }}
                  >
                    Sell for {co.cost}₻
                  </button>
                </span>
              </div>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
      })()}

      {/* DECK / DISCARD INSPECTOR MODAL */}
      {pileModal && (
        <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label={pileModal === 'deck' ? 'Draw deck viewer' : 'Discard pile viewer'} onClick={() => setPileModal(null)}>
          <div className="heg-modal-card" style={{ width: 'min(620px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong className="font-display" style={{ fontSize: 18, color: viewedRoleMeta.accent }}>
                {viewedPlayer.name} — {pileModal === 'deck' ? `Draw Deck (${viewedPlayer.deck.length})` : `Discard Pile (${viewedPlayer.discard.length})`}
              </strong>
              <button type="button" className="heg-btn" aria-label={pileModal === 'deck' ? 'Close draw deck viewer' : 'Close discard pile viewer'} onClick={() => setPileModal(null)}>
                <X size={15} />
              </button>
            </div>
            {pileModal === 'deck' ? (
              <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>{viewedPlayer.deck.length}</strong> face-down Action Cards remain in {viewedPlayer.name}&apos;s
                  class deck. At the start of each new round, you draw up to <strong>7 cards</strong>.
                </p>
                <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>
                  When the draw deck runs empty, your Discard Pile ({viewedPlayer.discard.length} cards) is automatically
                  shuffled into a fresh draw deck.
                </p>
              </div>
            ) : viewedPlayer.discard.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>No cards have been played or discarded yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {[...viewedPlayer.discard].reverse().map((c, idx) => (
                  <div
                    key={`${c.id}_${idx}`}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(12, 20, 34, 0.9)',
                      border: `1px solid ${viewedRoleMeta.color}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: 12, color: '#f8fafc' }}>{c.title}</strong>
                      <span style={{ fontSize: 9.5, color: viewedRoleMeta.accent, fontWeight: 700 }}>{c.subtitle}</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3, lineHeight: 1.35 }}>
                      {c.effectText}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* INTERACTIVE PARLIAMENTARY ELECTION MODAL */}
      {gameState.activeElection && (() => {
        const el = gameState.activeElection;
        const pDef = POLICY_DEFS[el.policyId];
        const tally = getElectionTally(gameState, el);
        const pendingHumanRole =
          (myLanRole && !el.confirmedRoles.includes(myLanRole) ? myLanRole : null) ??
          (!lanRoomId
            ? gameState.turnOrder.find((r) => !gameState.players[r].isAi && !el.confirmedRoles.includes(r)) ?? null
            : null);

        return (
          <div className="heg-modal-backdrop">
            <div className="heg-modal-card" style={{ width: 'min(580px, 100%)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fde68a', marginBottom: 6 }}>
                <Vote size={20} />
                <strong className="font-display" style={{ fontSize: 20 }}>
                  {el.immediate ? 'IMMEDIATE PARLIAMENTARY VOTE' : 'ELECTIONS PHASE VOTE'}
                </strong>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>
                {pDef.number}. {pDef.name}:{' '}
                <span style={{ color: '#94a3b8' }}>{el.fromSection}</span> →{' '}
                <span style={{ color: '#fde047' }}>{el.targetSection}</span> ({pDef.sections[el.targetSection].title})
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 14 }}>
                Proposed by <strong style={{ color: ROLE_META[el.proposer].accent }}>{gameState.players[el.proposer].name}</strong> ·{' '}
                {pDef.sections[el.targetSection].summary}
              </div>

              {/* 5 Drawn Cubes from Voting Bag */}
              <div style={{ padding: 12, borderRadius: 9, background: 'rgba(8,14,24,0.75)', border: '1px solid rgba(148,179,209,0.22)', marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 8 }}>
                  5 CUBES DRAWN FROM VOTING BAG
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                  {el.drawnCubes.map((cube, i) => (
                    <span
                      key={i}
                      className="heg-vote-cube"
                      style={{
                        background: ROLE_META[cube].color,
                        opacity: cube === 'middle' && gameState.playerCount === 2 ? 0.35 : 1,
                      }}
                      title={`${ROLE_META[cube].name} (${
                        cube === 'middle' && gameState.playerCount === 2
                          ? 'Neutral in 2P'
                          : el.stances[cube].toUpperCase()
                      })`}
                    >
                      {ROLE_META[cube].shortName[0]}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 900 }}>
                  <span style={{ color: '#4ade80' }}>IN FAVOR: {tally.favor}</span>
                  <span style={{ color: '#f87171' }}>AGAINST: {tally.against}</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                  Tiebreaker: On a tie, the proposer spends 1{' '}
                  <img src={HEGEMONY_CUTOUT_ASSETS.resources.influence} alt="Influence" className="heg-token-icon" />{' '}
                  Influence to pass; otherwise the Bill is rejected.
                </div>
              </div>

              {pendingHumanRole ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: ROLE_META[pendingHumanRole].accent }}>
                    {gameState.players[pendingHumanRole].name} — Cast Stance &amp; Influence Bid (You have {gameState.players[pendingHumanRole].goods.influence}🟣)
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={`heg-btn${voteStance === 'favor' ? ' heg-btn-gold' : ''}`}
                      onClick={() => setVoteStance('favor')}
                    >
                      👍 In Favor
                    </button>
                    <button
                      type="button"
                      className={`heg-btn${voteStance === 'against' ? ' heg-btn-gold' : ''}`}
                      disabled={pendingHumanRole === el.proposer}
                      onClick={() => setVoteStance('against')}
                    >
                      👎 Against
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12 }}>Spend Influence (+1 vote each):</span>
                    <input
                      type="number"
                      min={0}
                      max={gameState.players[pendingHumanRole].goods.influence}
                      value={voteInfBid}
                      onChange={(e) =>
                        setVoteInfBid(
                          Math.max(
                            0,
                            Math.min(gameState.players[pendingHumanRole].goods.influence, Number(e.target.value) || 0)
                          )
                        )
                      }
                      style={{ width: 64, padding: '5px 8px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #64748b' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="heg-btn heg-btn-gold"
                    style={{ padding: '9px 14px', fontSize: 13 }}
                    onClick={() =>
                      mutateShared((s) => submitElectionVote(s, pendingHumanRole, voteStance, voteInfBid))
                    }
                  >
                    Confirm Vote ({voteStance === 'favor' ? 'In Favor' : 'Against'} +{voteInfBid}🟣)
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: '#94a3b8' }}>Waiting for other voters to confirm...</span>
                  <button type="button" className="heg-btn heg-btn-gold" onClick={() => mutateShared(forceResolveElection)}>
                    Resolve Vote Now
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* GAME OVER VICTORY MODAL */}
      {gameState.phase === 'game_over' && gameState.finalBreakdown && gameState.winnerRole && (
        <div className="heg-modal-backdrop">
          <div className="heg-modal-card">
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <Trophy size={38} color="#fde047" />
              <h2 className="font-display" style={{ margin: '6px 0 4px', fontSize: 28, color: '#fde68a' }}>
                {gameState.players[gameState.winnerRole].name} Achieves Hegemony!
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
                Final Victory Points after 5 Rounds, Policy Alignment, Assets &amp; Loan Settlements
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {[...gameState.turnOrder]
                .sort((a, b) => gameState.players[b].vp - gameState.players[a].vp)
                .map((r, rank) => {
                  const bd = gameState.finalBreakdown![r];
                  return (
                    <div
                      key={r}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: ROLE_META[r].bg,
                        border: `1.5px solid ${rank === 0 ? '#fde047' : ROLE_META[r].color}`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong style={{ color: ROLE_META[r].accent, fontSize: 15 }}>
                          #{rank + 1} {gameState.players[r].name}
                        </strong>
                        <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                          Base {bd.baseVp} + Policies {bd.policyVp} + Assets {bd.assetVp}
                          {bd.loanPenalty > 0 ? ` − Loans ${bd.loanPenalty}` : ''}
                        </div>
                      </div>
                      <strong style={{ fontSize: 20, color: '#fde047' }}>★ {bd.total} VP</strong>
                    </div>
                  );
                })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="heg-btn heg-btn-gold" onClick={handleResetToSetup}>
                Play Again
              </button>
              <button type="button" className="heg-btn" onClick={onBackHome}>
                Back to Board Game Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
