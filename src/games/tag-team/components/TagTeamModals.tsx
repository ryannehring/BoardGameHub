import React from 'react';
import { createPortal } from 'react-dom';
import { Award, Eye, RotateCcw, ScrollText, Skull, Sparkles, Swords, X } from 'lucide-react';
import { HotkeysGuideModal } from '../../../hub/CombatCutsceneShell';
import { FIGHTERS } from '../fighters';
import {
  describeTreeActions,
  MERLIN_TREE,
  TREE_BRANCH_LABEL,
  TREE_NODES,
} from '../merlinTree';
import { enterBuildPhase, resolveNextClash } from '../tagTeamEngine';
import { TagTeamHelpCard, type TagTeamInspectTarget } from '../TagTeamHelpCard';
import type { ClashSummary, PendingKnowledgeChoice, TagTeamState } from '../types';
import { TAG_TEAM_HOTKEYS } from '../viewHelpers';

export interface TagTeamModalsProps {
  state: TagTeamState;
  lanRoomId: string | null;
  clientId: string;
  seatOwners: Record<string, string>;
  onClaimSeat: (playerId: string, force: boolean) => void;
  showLogDrawer: boolean;
  setShowLogDrawer: (show: boolean) => void;
  needsSeatClaim: boolean;
  clashIsPlaying: boolean;
  skipClashToEnd: () => void;
  handleRematch: () => void;
  handleLeaveOrReset: () => void;
  onBackHome: () => void;
  pendingKnowledge: PendingKnowledgeChoice | null;
  knowledgeOpen: boolean;
  knowledgeChooser: 0 | 1 | null;
  knowledgePeek: boolean;
  setKnowledgePeek: (peek: boolean) => void;
  knowledgeOptions: string[];
  pickKnowledge: (nodeId: string) => void;
  showFightPopup: boolean;
  clashPeek: boolean;
  setClashPeek: (peek: boolean) => void;
  setPopupDismissedRound: (round: number | null) => void;
  totalTurnsThisRound: number;
  autoFightAgreed: boolean;
  activeClash: ClashSummary | null;
  visualStats: { hp: [number, number][]; power: [number, number][] } | null;
  renderAnimatedClashArena: () => React.ReactNode;
  setCutscenesEnabled: (enabled: boolean) => void;
  renderAutoFightControl: () => React.ReactNode;
  fightFinished: boolean;
  setupIsAnimating: boolean;
  mutateShared: (fn: (s: TagTeamState) => TagTeamState) => void;
  showHotkeys: boolean;
  setShowHotkeys: (show: boolean) => void;
  inspectTarget: TagTeamInspectTarget | null;
  setInspectTarget: (t: TagTeamInspectTarget | null) => void;
}

export const TagTeamModals: React.FC<TagTeamModalsProps> = ({
  state,
  lanRoomId,
  clientId,
  seatOwners,
  onClaimSeat,
  showLogDrawer,
  setShowLogDrawer,
  needsSeatClaim,
  clashIsPlaying,
  skipClashToEnd,
  handleRematch,
  handleLeaveOrReset,
  onBackHome,
  pendingKnowledge,
  knowledgeOpen,
  knowledgeChooser,
  knowledgePeek,
  setKnowledgePeek,
  knowledgeOptions,
  pickKnowledge,
  showFightPopup,
  clashPeek,
  setClashPeek,
  setPopupDismissedRound,
  totalTurnsThisRound,
  autoFightAgreed,
  activeClash,
  visualStats,
  renderAnimatedClashArena,
  setCutscenesEnabled,
  renderAutoFightControl,
  fightFinished,
  setupIsAnimating,
  mutateShared,
  showHotkeys,
  setShowHotkeys,
  inspectTarget,
  setInspectTarget,
}) => {
  return (
    <>
      {/* Collapsible Battle Log Drawer */}
      {showLogDrawer && (
        <>
          <div
            className="tt-drawer-backdrop"
            onClick={() => setShowLogDrawer(false)}
          />
          <aside
            className="tt-log-drawer"
            aria-label="Combat Log Drawer"
          >
            <div className="tt-log-drawer-head">
              <div className="tt-log-drawer-title">
                <ScrollText size={16} />
                <span>Combat Chronicle</span>
                <span className="tt-count-badge">{state.log.length}</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowLogDrawer(false)}
                aria-label="Close Combat Log"
              >
                <X size={15} />
              </button>
            </div>
            <div className="tt-log-drawer-body">
              {state.log.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--tt-text-muted)', padding: 12 }}>
                  No combat events recorded yet. Reveal Turn #1 to begin!
                </div>
              ) : (
                state.log.map((entry) => (
                  <div
                    key={entry.id}
                    className={`tt-log-entry cat-${entry.category}`}
                  >
                    {entry.message}
                  </div>
                ))
              )}
            </div>
          </aside>
        </>
      )}

      {/* Seat Claim Modal */}
      {needsSeatClaim && (
        <div className="tt-modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h2 className="modal-title">Choose Your Seat</h2>
            <p className="modal-subtitle">
              Select which player you are controlling in Tag Team room{' '}
              <strong>{lanRoomId}</strong>.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => {
                const taken = Boolean(
                  seatOwners[p.id] && seatOwners[p.id] !== clientId
                );
                return (
                  <div
                    key={p.id}
                    className="dash-card-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                    }}
                  >
                    <div>
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {FIGHTERS[p.fighters[0].fighterId].name} &amp;{' '}
                        {FIGHTERS[p.fighters[1].fighterId].name}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        taken ? 'btn-ghost' : 'btn-primary'
                      }`}
                      onClick={() => onClaimSeat(p.id, taken)}
                    >
                      {taken ? 'Reclaim Seat' : `Play as ${p.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* KO / Match Over Modal (waits until final clash animation finishes playing!) */}
      {state.winnerIndex !== null && !clashIsPlaying && (
        <div className="tt-modal-backdrop">
          <div
            className="modal-card"
            style={{
              maxWidth: 480,
              textAlign: 'center',
              borderColor: '#facc15',
            }}
          >
            <div style={{ marginBottom: 10 }}>
              {state.winnerIndex === 'draw' ? (
                <Skull size={48} color="#facc15" />
              ) : (
                <Award size={48} color="#34d399" />
              )}
            </div>
            <h2 className="modal-title" style={{ fontSize: 28 }}>
              {state.winnerIndex === 'draw'
                ? 'DRAW!'
                : `${state.players[state.winnerIndex].name.toUpperCase()} WINS!`}
            </h2>
            <p className="modal-subtitle">{state.winReason}</p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRematch}
              >
                <RotateCcw size={15} /> Rematch
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleLeaveOrReset}
              >
                Change Fighters
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onBackHome}
              >
                Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MERLIN — GAIN ANCIENT KNOWLEDGE: choose where the Special marker advances (Arthur's Legacy) */}
      {pendingKnowledge && knowledgeOpen &&
        typeof document !== 'undefined' &&
        (() => {
          const side = pendingKnowledge.side;
          const merlin = state.players[side].fighters[pendingKnowledge.fighterIdx];
          const markers = merlin.treeMarkers ?? [];
          const activeIdx = merlin.treeActive ?? null;
          const cur = activeIdx !== null ? TREE_NODES[markers[activeIdx]] : null;
          const children = cur ? MERLIN_TREE.filter((n) => n.parent === cur.id) : [];
          const optionLabel = (id: string) => {
            const n = TREE_NODES[id];
            if (n.branch) return TREE_BRANCH_LABEL[n.branch];
            return id === 'up' ? 'Up the trunk (Heal or Block Branch next)' : 'Down the roots (Attack or Direct Damage Branch next)';
          };
          const disabledReason = (id: string) => {
            if (knowledgeOptions.includes(id)) return null;
            const n = TREE_NODES[id];
            return n.branch
              ? `Another Special marker is already on the ${TREE_BRANCH_LABEL[n.branch]}`
              : 'Every Branch beyond this space is already taken';
          };
          return createPortal(
            knowledgePeek ? (
              <div
                className="bgh-cs-peek-bar"
                role="status"
                aria-live="polite"
                style={{ ['--cs-accent' as string]: '#a78bfa' }}
              >
                <span className="bgh-cs-peek-label">
                  <Sparkles size={14} color="#a78bfa" />
                  <strong>Merlin: choose where Ancient Knowledge leads</strong>
                </span>
                <button
                  type="button"
                  className="bgh-cs-btn is-primary"
                  onClick={() => setKnowledgePeek(false)}
                >
                  <Eye size={13} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd>
                </button>
              </div>
            ) : (
              <div
                className="bgh-cs-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Merlin gains Ancient Knowledge"
                style={{ ['--cs-accent' as string]: '#a78bfa' }}
              >
                <div className="bgh-cs-modal tt-knowledge-modal">
                  <div className="bgh-cs-head">
                    <div>
                      <div className="bgh-cs-kicker">
                        <Sparkles size={12} /> {state.players[side].name.toUpperCase()} · MERLIN’S TREE
                        {pendingKnowledge.remaining > 1 ? ` · ${pendingKnowledge.remaining} MOVES LEFT` : ''}
                      </div>
                      <h2 className="bgh-cs-title">Gain Ancient Knowledge</h2>
                    </div>
                  </div>
                  <div className="tt-knowledge-body">
                    <div className="tt-knowledge-tree">
                      <img src={FIGHTERS.merlin.boardBackUrl} alt="Merlin’s Tree board" />
                      {markers.map((nid, mi) => {
                        const n = TREE_NODES[nid];
                        if (!n) return null;
                        return (
                          <span
                            key={`m-${nid}-${mi}`}
                            className={`tt-tree-marker${mi === activeIdx ? ' is-active' : ''}`}
                            style={{ left: `${n.x}%`, top: `${n.y}%` }}
                          />
                        );
                      })}
                      {knowledgeOptions.map((id, oi) => {
                        const n = TREE_NODES[id];
                        return (
                          <span
                            key={`o-${id}`}
                            className="tt-tree-option-dot"
                            style={{ left: `${n.x}%`, top: `${n.y}%` }}
                            aria-hidden="true"
                          >
                            {oi + 1}
                          </span>
                        );
                      })}
                    </div>
                    <div className="tt-knowledge-options">
                      <p className="tt-knowledge-hint">
                        Move Merlin’s active Special marker 1 space. Each Branch holds only one marker; reaching a ringed Branch end gives Merlin 1 Power and starts the next marker from the Pool.
                      </p>
                      {children.map((n) => {
                        const reason = disabledReason(n.id);
                        const num = knowledgeOptions.indexOf(n.id) + 1;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            className="tt-knowledge-option"
                            disabled={Boolean(reason)}
                            title={reason ?? undefined}
                            onClick={() => pickKnowledge(n.id)}
                          >
                            <span className="tt-knowledge-num">{reason ? '–' : num}</span>
                            <span className="tt-knowledge-text">
                              <strong>{optionLabel(n.id)}</strong>
                              <span>
                                {n.actions.length ? `Adds: ${describeTreeActions(n.actions)}` : 'No Action on this space'}
                                {n.end ? ' · Branch end: +1 Power' : ''}
                              </span>
                              {reason && <em>{reason}</em>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="bgh-cs-foot">
                    <button
                      type="button"
                      className="bgh-cs-btn is-accent"
                      onClick={() => setKnowledgePeek(true)}
                      title="Peek at the arena behind this choice (P)"
                    >
                      <Eye size={13} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
                    </button>
                  </div>
                </div>
              </div>
            ),
            document.body
          );
        })()}

      {pendingKnowledge && knowledgeChooser === null && (
        <div className="tt-knowledge-wait" role="status" aria-live="polite">
          <Sparkles size={13} /> Waiting for {state.players[pendingKnowledge.side].name} to choose Merlin’s Tree Branch…
        </div>
      )}

      {/* POPPED-OUT ANIMATED FIGHT ARENA POPUP (portaled to document.body; full step-by-step animation + Reveal Turn + Multiplayer Auto-Fight inside!) */}
      {showFightPopup &&
        typeof document !== 'undefined' &&
        createPortal(
          clashPeek ? (
            <div
              className="bgh-cs-peek-bar"
              role="status"
              aria-live="polite"
              style={{ ['--cs-accent' as string]: '#f97316' }}
            >
              <span className="bgh-cs-peek-label">
                <Swords size={14} color="#f97316" />
                <strong>
                  Round {state.round} · Turn{' '}
                  {Math.min(state.fightTurnIndex, totalTurnsThisRound)}/{totalTurnsThisRound}
                </strong>
              </span>
              <button
                type="button"
                className="bgh-cs-btn is-primary"
                onClick={() => setClashPeek(false)}
              >
                <Eye size={13} /> Return to Fight <kbd className="bgh-cs-kbd">P</kbd>
              </button>
              <button
                type="button"
                className="bgh-cs-btn"
                onClick={() => {
                  setPopupDismissedRound(state.round);
                  setClashPeek(false);
                }}
              >
                Minimize <kbd className="bgh-cs-kbd">Esc</kbd>
              </button>
            </div>
          ) : (
            <div
              className="bgh-cs-backdrop tt-fight-popup-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={`Round ${state.round} Fight Arena`}
              style={{ ['--cs-accent' as string]: '#f97316' }}
            >
              <div className="bgh-cs-modal tt-fight-popup">
                {/* Popup Header */}
                <div className="bgh-cs-head">
                  <div>
                    <div className="bgh-cs-kicker">
                      <Swords size={12} /> TAG TEAM · ROUND {state.round} · TURN{' '}
                      {Math.min(state.fightTurnIndex, totalTurnsThisRound)} OF{' '}
                      {totalTurnsThisRound}
                      {autoFightAgreed && (
                        <span className="tt-popup-auto-pill">AUTO-FIGHT ACTIVE</span>
                      )}
                    </div>
                    <h2 className="bgh-cs-title">
                      {activeClash
                        ? `${FIGHTERS[activeClash.p1FighterId].name} vs ${
                            FIGHTERS[activeClash.p2FighterId].name
                          }`
                        : `Round ${state.round} Fight Arena`}
                    </h2>
                  </div>
                  <div className="bgh-cs-head-actions">
                    <button
                      type="button"
                      className="bgh-cs-btn is-accent"
                      onClick={() => setClashPeek(true)}
                      title="Peek at the full arena & Fight Decks behind the popup (P)"
                    >
                      <Eye size={13} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
                    </button>
                    <button
                      type="button"
                      className="bgh-cs-close"
                      onClick={() => {
                        setPopupDismissedRound(state.round);
                        setClashPeek(false);
                      }}
                      aria-label="Minimize fight popup"
                      title="Minimize fight popup to inline ring (Esc)"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Live Animated Fighter HP & Power Strip (updates step-by-step with visualStats!) */}
                <div className="tt-popup-vitality-strip">
                  {([0, 1] as const).map((side) => {
                    const p = state.players[side];
                    return (
                      <div key={p.id} className="tt-popup-team-vitals">
                        <span className="tt-popup-team-label">{p.name}</span>
                        <div className="tt-popup-fighters-mini">
                          {p.fighters.map((f, fi) => {
                            const def = FIGHTERS[f.fighterId];
                            const liveHp = visualStats ? visualStats.hp[side][fi] : f.hp;
                            const livePow = visualStats
                              ? visualStats.power[side][fi]
                              : f.power;
                            const pct = Math.max(
                              0,
                              Math.min(100, (liveHp / Math.max(1, f.maxHp)) * 100)
                            );
                            const isActive = p.activeFighterIndex === fi;
                            return (
                              <div
                                key={f.fighterId}
                                className={`tt-popup-fighter-pill${
                                  isActive ? ' is-active' : ''
                                }${liveHp <= 0 ? ' is-ko' : ''}`}
                                style={{ ['--tt-fcol' as string]: def.color }}
                              >
                                <img
                                  src={def.portraitUrl}
                                  alt={def.name}
                                  className="tt-popup-fighter-thumb"
                                />
                                <div className="tt-popup-fighter-info">
                                  <div className="tt-popup-fighter-top">
                                    <strong>{def.name}</strong>
                                    <span>
                                      {liveHp}/{f.maxHp} HP · ⚡{livePow}
                                    </span>
                                  </div>
                                  <div className="tt-popup-hp-bar">
                                    <div
                                      className="tt-popup-hp-fill"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Full Live Animated Fight Stage (AnimatedActionCard + BattleProjectileLane + BattleStepBanner!) */}
                <div className="tt-popup-stage-host">{renderAnimatedClashArena()}</div>

                {/* Interactive Fight Controls Right Inside the Popup */}
                <div className="bgh-cs-foot tt-popup-foot">
                  <button
                    type="button"
                    className="bgh-cs-link"
                    onClick={() => {
                      setCutscenesEnabled(false);
                      setClashPeek(false);
                    }}
                  >
                    Prefer inline board? Turn Combat Cutscenes Off
                  </button>

                  <div className="tt-popup-controls">
                    {renderAutoFightControl()}
                    {state.phase === 'fight' && !fightFinished ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={needsSeatClaim || setupIsAnimating}
                        onClick={() => {
                          if (clashIsPlaying) skipClashToEnd();
                          mutateShared((s) => resolveNextClash(s));
                        }}
                      >
                        <Swords size={15} /> Reveal Turn #{state.fightTurnIndex + 1}
                        <span className="tt-kbd-hint">Space</span>
                      </button>
                    ) : state.phase === 'fight' && fightFinished ? (
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={needsSeatClaim || clashIsPlaying}
                        onClick={() => mutateShared((s) => enterBuildPhase(s))}
                      >
                        <Sparkles size={15} />{' '}
                        {clashIsPlaying
                          ? 'Resolving Final Clash...'
                          : 'Enter BUILD! Step'}
                        {!clashIsPlaying && (
                          <span className="tt-kbd-hint">Space</span>
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ),
          document.body
        )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Tag Team — Keyboard Hotkeys"
          subtitle="Step through clashes, toggle Auto-Fight, and manage Cutscenes from your keyboard."
          accentColor="#f97316"
          shortcuts={TAG_TEAM_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* Contextual Fighter, Card, and Rules/Icon Legend Inspector */}
      <TagTeamHelpCard
        target={inspectTarget}
        onSelectTarget={setInspectTarget}
        onClose={() => setInspectTarget(null)}
      />
    </>
  );
};
