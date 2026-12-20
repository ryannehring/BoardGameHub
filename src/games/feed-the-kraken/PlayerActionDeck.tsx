import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Shield,
  Skull,
  Sparkles,
} from 'lucide-react';
import { FTK_ASSETS } from './assets';
import {
  FACTION_META,
  getMapNode,
  getMutinyThreshold,
  NAV_EFFECT_INFO,
  ROLE_META,
} from './data';
import {
  getAlivePlayers,
  getCultLeader,
  getEligibleConversionTargets,
  getEligibleOfficers,
  getLegalFloggingChoices,
  getPlayer,
} from './engine';
import type { Faction, FeedTheKrakenState, NavigationCard, PlayerState } from './types';

export interface PlayerActionHandlers {
  onConfirmBriefing: (playerId: string) => void;
  onAppointTeam: (ltId: string | null, navId: string) => void;
  onSubmitMutiny: (playerId: string, guns: number) => void;
  onEliminateTie: (targetId: string) => void;
  onCaptainPickNav: (cardId: string) => void;
  onLieutenantPickNav: (cardId: string) => void;
  onNavigatorPlayNav: (cardId: string) => void;
  onNavigatorJump: () => void;
  onEmergencyNavigator: (navId: string) => void;
  onCabinSearch: (targetId: string) => void;
  onFloggingTarget: (targetId: string) => void;
  onFloggingReveal: (notFaction: Faction) => void;
  onOffWithTongue: (targetId: string) => void;
  onFeedKraken: (targetId: string) => void;
  onMermaidTarget: (targetId: string) => void;
  onTelescopeTarget: (targetId: string) => void;
  onTelescopeDecide: (keep: boolean) => void;
  onRitualConvert: (targetId: string) => void;
  onRitualGunsStash: (dist: Record<string, number>) => void;
  onRitualCultSearchDone: () => void;
}

interface PlayerActionDeckProps {
  state: FeedTheKrakenState;
  viewerId: string;
  handlers: PlayerActionHandlers;
  /** On phones, start Sea Bag sealed by default so couch neighbors can't peek. */
  defaultRoleHidden?: boolean;
  compact?: boolean;
}

function roleArt(role: PlayerState['role']): string {
  switch (role) {
    case 'sailor':
      return FTK_ASSETS.cards.sailor;
    case 'pirate':
      return FTK_ASSETS.cards.pirate;
    case 'cult_leader':
      return FTK_ASSETS.cards.cultLeader;
    case 'cultist':
      return FTK_ASSETS.cards.cultist;
  }
}

function navArt(card: NavigationCard): string {
  if (card.color === 'blue') return FTK_ASSETS.cards.navBlue;
  if (card.color === 'red') return FTK_ASSETS.cards.navRed;
  return FTK_ASSETS.cards.navYellow;
}

export const SecretSeaBagCard: React.FC<{
  state: FeedTheKrakenState;
  viewer: PlayerState;
  defaultHidden?: boolean;
}> = ({ state, viewer, defaultHidden = true }) => {
  const [revealed, setRevealed] = useState(!defaultHidden);
  const meta = ROLE_META[viewer.role];
  const fMeta = FACTION_META[viewer.faction];

  const allies = (() => {
    if (viewer.role === 'pirate') {
      return state.players.filter((p) => p.role === 'pirate' && p.id !== viewer.id);
    }
    if (viewer.role === 'cult_leader') {
      return state.players.filter((p) => p.faction === 'cult' && p.id !== viewer.id);
    }
    if (viewer.role === 'cultist') {
      const leader = getCultLeader(state);
      return leader && leader.id !== viewer.id ? [leader] : [];
    }
    return [];
  })();

  const intel = state.privateIntel[viewer.id] ?? [];

  return (
    <div className="ftk-seabag-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Lock size={14} color="#f4d38c" />
          <strong style={{ fontSize: 12.5, letterSpacing: '0.06em', color: '#f4d38c' }}>
            {viewer.name.toUpperCase()}’S SECRET SEA BAG
          </strong>
        </div>
        <button
          type="button"
          className="ftk-btn is-sm"
          onClick={() => setRevealed((v) => !v)}
          aria-expanded={revealed}
        >
          {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
          {revealed ? 'Hide Role' : 'Peek Role'}
        </button>
      </div>

      {!revealed ? (
        <div
          className="ftk-seabag-sealed"
          style={{
            marginTop: 10,
            padding: '12px 14px',
            borderRadius: 10,
            background: 'rgba(6, 11, 18, 0.78)',
            border: '1px dashed rgba(212, 169, 98, 0.35)',
            fontSize: 12.5,
            color: '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <span>
            Role sealed for privacy. <span className="ftk-seabag-hint">Tap “Peek Role” when no one is looking!</span>
          </span>
          <span className="ftk-pill">
            <img src={FTK_ASSETS.pieces.gun} alt="Guns" className="ftk-piece-ico is-sm" /> {viewer.guns}
          </span>
        </div>
      ) : (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div className="ftk-seabag-art" style={{ borderColor: fMeta.color }}>
              <img src={roleArt(viewer.role)} alt={meta.name} draggable={false} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: fMeta.color }}>{meta.name}</div>
              <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4, marginTop: 3 }}>
                {meta.description}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 7 }}>
                <span className="ftk-pill">
                  <img src={FTK_ASSETS.pieces.gun} alt="Guns" className="ftk-piece-ico is-sm" /> {viewer.guns} Gun
                  {viewer.guns === 1 ? '' : 's'}
                </span>
                {viewer.immuneToConversion && (
                  <span className="ftk-pill" style={{ color: '#86efac', borderColor: 'rgba(34,197,94,0.45)' }}>
                    <Shield size={11} /> Cult-Immune
                  </span>
                )}
                {viewer.silenced && (
                  <span className="ftk-pill" style={{ color: '#fca5a5', borderColor: 'rgba(248,113,113,0.45)' }}>
                    Silenced
                  </span>
                )}
              </div>
            </div>
          </div>

          {allies.length > 0 && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: 8,
                background: fMeta.bg,
                border: `1px solid ${fMeta.color}`,
                fontSize: 12,
              }}
            >
              <strong>
                {viewer.role === 'pirate'
                  ? 'Fellow Pirates:'
                  : viewer.role === 'cult_leader'
                  ? 'Your Cultists:'
                  : 'Your Cult Leader:'}
              </strong>{' '}
              {allies.map((a) => a.name).join(', ')}
            </div>
          )}

          {intel.length > 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#f4d38c', letterSpacing: '0.06em' }}>
                PRIVATE INTEL LOG
              </div>
              {intel.slice(0, 4).map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    fontSize: 11.5,
                    padding: '6px 9px',
                    borderRadius: 8,
                    background: 'rgba(9, 15, 23, 0.85)',
                    borderLeft: '3px solid #f4d38c',
                    color: '#e2e8f0',
                  }}
                >
                  <strong>R{entry.round} — {entry.title}:</strong> {entry.detail}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const PlayerActionDeck: React.FC<PlayerActionDeckProps> = ({
  state,
  viewerId,
  handlers,
  defaultRoleHidden = false,
}) => {
  const viewer = getPlayer(state, viewerId);
  const [selectedLt, setSelectedLt] = useState<string | null>(null);
  const [selectedNav, setSelectedNav] = useState<string | null>(null);
  const [mutinyGuns, setMutinyGuns] = useState<number>(0);
  const [confirmJump, setConfirmJump] = useState(false);
  const [stashAlloc, setStashAlloc] = useState<Record<string, number>>({});

  // Reset local pickers whenever phase or round changes
  useEffect(() => {
    setSelectedLt(null);
    setSelectedNav(null);
    setMutinyGuns(0);
    setConfirmJump(false);
    setStashAlloc({});
  }, [state.phase, state.round, viewerId]);

  if (!viewer) {
    return (
      <div className="ftk-panel" style={{ fontSize: 13, color: '#94a3b8' }}>
        Select a crew seat to view private cards and actions.
      </div>
    );
  }

  const isCaptain = state.captainId === viewer.id;
  const isLieutenant = state.lieutenantId === viewer.id;
  const isNavigator = state.navigatorId === viewer.id;
  const isCultLeader = viewer.initialRole === 'cult_leader' && !viewer.overboard;
  const currentNode = getMapNode(state.journey, state.shipNodeId);
  const threshold = getMutinyThreshold(state.players.length);

  const renderNavCardOption = (
    card: NavigationCard,
    idx: number,
    ctaLabel: string,
    onChoose: (id: string) => void
  ) => {
    const destId = currentNode.edges[card.color];
    const dest = destId ? getMapNode(state.journey, destId) : null;
    const eff = NAV_EFFECT_INFO[card.effect];
    return (
      <div key={card.id} className={`ftk-nav-card color-${card.color}`}>
        <div className="ftk-nav-card-art">
          <img src={navArt(card)} alt={card.title} draggable={false} />
        </div>
        <div className="ftk-nav-card-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <strong style={{ fontSize: 13.5, color: '#f8f3e8' }}>{card.title}</strong>
            <kbd
              style={{
                fontSize: 10.5,
                padding: '1px 5px',
                borderRadius: 4,
                background: 'rgba(255,255,255,0.1)',
                color: '#cbd5e1',
              }}
            >
              {idx + 1}
            </kbd>
          </div>
          <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.35 }}>
            <strong>{eff.title}:</strong> {eff.description}
          </div>
          {dest && (
            <div style={{ fontSize: 11, color: '#fde68a' }}>
              Sails to: <strong>{dest.name}</strong>
              {dest.harborWinner ? ` (${FACTION_META[dest.harborWinner].plural} WIN!)` : ''}
            </div>
          )}
          <button
            type="button"
            className={`ftk-btn ${card.color === 'blue' ? 'is-sailor' : card.color === 'red' ? 'is-danger' : 'is-cult'}`}
            style={{ marginTop: 'auto', width: '100%' }}
            onClick={() => onChoose(card.id)}
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    );
  };

  const renderPhaseBody = () => {
    if (state.phase === 'game_over') {
      const winner = state.winnerFaction;
      return (
        <div className="ftk-panel" style={{ borderColor: winner ? FACTION_META[winner].color : '#f4d38c' }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: winner ? FACTION_META[winner].color : '#f4d38c' }}>
            {winner ? `${FACTION_META[winner].plural} Win the Voyage!` : 'Voyage Complete'}
          </div>
          <p style={{ margin: '6px 0 10px', fontSize: 13, color: '#e2e8f0' }}>{state.winReason}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 7 }}>
            {state.players.map((p) => (
              <div
                key={p.id}
                style={{
                  padding: '7px 9px',
                  borderRadius: 8,
                  background: FACTION_META[p.faction].bg,
                  border: `1px solid ${FACTION_META[p.faction].color}`,
                  fontSize: 12,
                }}
              >
                <strong>{p.name}</strong>
                <div style={{ color: FACTION_META[p.faction].color, fontWeight: 700 }}>
                  {ROLE_META[p.role].name}
                  {p.role !== p.initialRole ? ' (Converted)' : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (viewer.overboard) {
      return (
        <div className="ftk-panel" style={{ textAlign: 'center', padding: 18 }}>
          <Skull size={26} color="#f87171" style={{ marginBottom: 6 }} />
          <div style={{ fontWeight: 800, fontSize: 15 }}>You Are Overboard!</div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: '#94a3b8' }}>
            Stay silent and watch the rest of the voyage — you still win if the{' '}
            <strong style={{ color: FACTION_META[viewer.faction].color }}>
              {FACTION_META[viewer.faction].plural}
            </strong>{' '}
            triumph!
          </p>
        </div>
      );
    }

    // 1. Opening Role Briefing
    if (state.phase === 'role_briefing') {
      return (
        <div className="ftk-panel">
          <div style={{ fontWeight: 800, fontSize: 15, color: '#f4d38c', marginBottom: 6 }}>
            <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Check Your Secret Sea Bag
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: '#cbd5e1' }}>
            Peek at your secret faction card above. Pirates already know their fellow Pirates! When ready, tap below.
          </p>
          {viewer.briefingConfirmed ? (
            <div className="ftk-status-tag is-ready" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              <Check size={14} /> Ready! Waiting for remaining crewmates…
            </div>
          ) : (
            <button
              type="button"
              className="ftk-btn is-gold"
              onClick={() => handlers.onConfirmBriefing(viewer.id)}
            >
              <Check size={15} /> Sea Bag Checked — Ready to Sail!
            </button>
          )}
        </div>
      );
    }

    // 2. Appoint Bridge Crew
    if (state.phase === 'appoint_team') {
      if (!isCaptain) {
        const cap = getPlayer(state, state.captainId);
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f4d38c' }}>Awaiting Captain’s Orders</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Captain <strong>{cap?.name}</strong> is choosing this round’s <strong>Lieutenant</strong> and{' '}
              <strong>Navigator</strong>. Discuss openly!
            </p>
          </div>
        );
      }

      const eligible = getEligibleOfficers(state, false);
      const alive = getAlivePlayers(state);
      if (alive.length <= 2) {
        const sole = eligible[0] ?? alive.find((p) => p.id !== viewer.id) ?? viewer;
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f4d38c' }}>Skeleton Crew!</strong>
            <p style={{ margin: '6px 0 12px', fontSize: 13, color: '#cbd5e1' }}>
              Only {alive.length} crew remain aboard. Sail straight into navigation with {sole.name}.
            </p>
            <button
              type="button"
              className="ftk-btn is-gold"
              onClick={() => handlers.onAppointTeam(null, sole.id)}
            >
              Draw Navigation Cards
            </button>
          </div>
        );
      }

      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <strong style={{ color: '#f4d38c', fontSize: 15 }}>You Are the Captain — Appoint Your Bridge Crew</strong>
            <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 2 }}>
              Tap <strong>1 Lieutenant</strong> (draws 2 cards) and <strong>1 Navigator</strong> (steers the ship).
              Off-Duty crew cannot be appointed.
            </div>
          </div>

          <div className="ftk-target-grid ftk-appoint-grid">
            {state.players
              .filter((p) => p.id !== viewer.id && !p.overboard)
              .map((p) => {
                const disabled = p.offDuty;
                const isLt = selectedLt === p.id;
                const isNav = selectedNav === p.id;
                return (
                  <div
                    key={p.id}
                    className="ftk-pick-cell"
                    style={{
                      padding: 9,
                      borderRadius: 10,
                      border: `1.5px solid ${
                        isLt ? '#f87171' : isNav ? '#38bdf8' : 'rgba(212,169,98,0.28)'
                      }`,
                      background: 'rgba(14, 22, 33, 0.92)',
                      opacity: disabled ? 0.45 : 1,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>{p.name}</strong>
                      <span style={{ fontSize: 11, color: '#cbd5e1' }}>🔫 {p.guns}</span>
                    </div>
                    {disabled ? (
                      <span className="ftk-status-tag is-offduty">Off-Duty</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className={`ftk-btn is-sm${isLt ? ' is-danger' : ''}`}
                          style={{ flex: 1, padding: '4px 6px' }}
                          onClick={() => {
                            if (selectedNav === p.id) setSelectedNav(null);
                            setSelectedLt(isLt ? null : p.id);
                          }}
                        >
                          {isLt ? '✓ Lt' : 'Lieutenant'}
                        </button>
                        <button
                          type="button"
                          className={`ftk-btn is-sm${isNav ? ' is-sailor' : ''}`}
                          style={{ flex: 1, padding: '4px 6px' }}
                          onClick={() => {
                            if (selectedLt === p.id) setSelectedLt(null);
                            setSelectedNav(isNav ? null : p.id);
                          }}
                        >
                          {isNav ? '✓ Nav' : 'Navigator'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          <button
            type="button"
            className="ftk-btn is-gold"
            disabled={!selectedLt || !selectedNav}
            onClick={() => {
              if (selectedLt && selectedNav) handlers.onAppointTeam(selectedLt, selectedNav);
            }}
          >
            Confirm Bridge Crew &amp; Face Mutiny Vote
          </button>
        </div>
      );
    }

    // 3. Mutiny Phase
    if (state.phase === 'mutiny') {
      const cap = getPlayer(state, state.captainId);
      const lt = getPlayer(state, state.lieutenantId);
      const nav = getPlayer(state, state.navigatorId);
      if (isCaptain) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#fb923c' }}>Mutiny Vote in Progress!</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              You appointed <strong>{lt?.name}</strong> (Lieutenant) and <strong>{nav?.name}</strong> (Navigator).
              The crew needs <strong>{threshold}+ guns</strong> to overthrow you!
            </p>
          </div>
        );
      }

      const alreadyBid = viewer.id in state.mutinyBids;
      if (alreadyBid) {
        return (
          <div className="ftk-panel">
            <div className="ftk-status-tag is-ready" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              <Check size={14} /> Secret Fist Locked ({state.mutinyBids[viewer.id]} gun
              {state.mutinyBids[viewer.id] === 1 ? '' : 's'})! Waiting for remaining crew…
            </div>
          </div>
        );
      }

      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <strong style={{ color: '#fb923c', fontSize: 15 }}>
              <Flame size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />
              Secret Mutiny Vote — Threshold: {threshold} Guns
            </strong>
            <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 3 }}>
              Team: Captain <strong>{cap?.name}</strong> → Lt <strong>{lt?.name}</strong> &amp; Nav{' '}
              <strong>{nav?.name}</strong>.
              <br />
              If total ≥ {threshold}, all revealed guns are <strong>spent</strong> &amp; highest bidder becomes Captain.
              If total &lt; {threshold}, all guns are <strong>kept</strong>!
            </div>
          </div>

          <div className="ftk-gun-selector" role="radiogroup" aria-label="Choose guns to commit to mutiny">
            {Array.from({ length: viewer.guns + 1 }, (_, n) => (
              <button
                key={n}
                type="button"
                className={`ftk-gun-pill${mutinyGuns === n ? ' is-selected' : ''}`}
                onClick={() => setMutinyGuns(n)}
              >
                {n > 0 && <img src={FTK_ASSETS.pieces.gun} alt="" className="ftk-piece-ico is-sm" />}
                {n === 0 ? '0 (Loyal)' : n}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`ftk-btn ${mutinyGuns > 0 ? 'is-danger' : 'is-gold'}`}
            onClick={() => handlers.onSubmitMutiny(viewer.id, mutinyGuns)}
          >
            {mutinyGuns === 0
              ? 'Support Captain (Commit 0 Guns)'
              : `Mutiny! Secretly Commit ${mutinyGuns} Gun${mutinyGuns === 1 ? '' : 's'}`}
          </button>
        </div>
      );
    }

    // 4. Mutiny Tiebreak
    if (state.phase === 'mutiny_tiebreak') {
      if (!isCaptain) {
        const cap = getPlayer(state, state.captainId);
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#fb923c' }}>Mutiny Tie-Break!</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Outgoing Captain <strong>{cap?.name}</strong> is eliminating a tied mutineer.
            </p>
          </div>
        );
      }
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#fb923c', fontSize: 15 }}>
            Mutiny Tie-Break — Choose One Contender to Eliminate
          </strong>
          <div className="ftk-target-grid">
            {state.mutinyTiedIds.map((id) => {
              const p = getPlayer(state, id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  className="ftk-target-btn"
                  onClick={() => handlers.onEliminateTie(id)}
                >
                  <strong>Eliminate {p.name}</strong>
                  <span style={{ fontSize: 11, color: '#fca5a5' }}>Forfeits Captaincy</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 5. Captain Navigation Draw
    if (state.phase === 'nav_captain') {
      if (!isCaptain || !state.pendingNav) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f4d38c' }}>Secret Navigation — Captain Choosing</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Captain <strong>{getPlayer(state, state.captainId)?.name}</strong> is secretly sealing 1 of 2 navigation
              cards into the Logbook.
            </p>
          </div>
        );
      }
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#f4d38c', fontSize: 15 }}>
            Captain’s Secret Draw — Seal 1 Card in the Logbook (Discard the Other)
          </strong>
          <div className="ftk-nav-cards-grid">
            {state.pendingNav.captainDraw.map((c, idx) =>
              renderNavCardOption(c, idx, 'Seal in Logbook', handlers.onCaptainPickNav)
            )}
          </div>
        </div>
      );
    }

    // 6. Lieutenant Navigation Draw
    if (state.phase === 'nav_lieutenant') {
      if (!isLieutenant || !state.pendingNav) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f87171' }}>Secret Navigation — Lieutenant Choosing</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Lieutenant <strong>{getPlayer(state, state.lieutenantId)?.name}</strong> is sealing 1 of 2 navigation
              cards into the Logbook.
            </p>
          </div>
        );
      }
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#fecaca', fontSize: 15 }}>
            Lieutenant’s Secret Draw — Seal 1 Card in the Logbook (Discard the Other)
          </strong>
          <div className="ftk-nav-cards-grid">
            {state.pendingNav.lieutenantDraw.map((c, idx) =>
              renderNavCardOption(c, idx, 'Seal in Logbook', handlers.onLieutenantPickNav)
            )}
          </div>
        </div>
      );
    }

    // 7. Navigator Plays Card OR Jumps Overboard!
    if (state.phase === 'nav_navigator') {
      if (!isNavigator || !state.pendingNav) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#38bdf8' }}>Secret Navigation — Navigator at the Helm</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Navigator <strong>{getPlayer(state, state.navigatorId)?.name}</strong> is reading the Captain’s Logbook
              and steering <em>The Instabil</em>…
            </p>
          </div>
        );
      }
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#7dd3fc', fontSize: 15 }}>
            Navigator’s Helm — Choose 1 Course to Sail (Discard the Other Secretly)
          </strong>
          <div className="ftk-nav-cards-grid">
            {state.pendingNav.navigatorOptions.map((c, idx) =>
              renderNavCardOption(c, idx, 'Steer This Course!', handlers.onNavigatorPlayNav)
            )}
          </div>

          <div
            style={{
              marginTop: 4,
              paddingTop: 10,
              borderTop: '1px solid rgba(255,255,255,0.12)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 12, color: '#fca5a5' }}>
              <AlertTriangle size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Trapped by two losing cards? Refuse orders &amp; jump overboard (eliminates you; triggers Emergency Navigation).
            </span>
            {!confirmJump ? (
              <button type="button" className="ftk-btn is-sm is-danger" onClick={() => setConfirmJump(true)}>
                Jump Overboard…
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="ftk-btn is-sm" onClick={() => setConfirmJump(false)}>
                  Cancel
                </button>
                <button type="button" className="ftk-btn is-sm is-danger" onClick={handlers.onNavigatorJump}>
                  Confirm: Leap into the Sea!
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // 8. Emergency Navigator
    if (state.phase === 'emergency_navigator') {
      if (!isCaptain) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#fb923c' }}>Emergency Navigation!</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Captain <strong>{getPlayer(state, state.captainId)?.name}</strong> is appointing an Emergency Navigator
              (Off-Duty allowed, no Mutiny!).
            </p>
          </div>
        );
      }
      const candidates = getAlivePlayers(state).filter(
        (p) => p.id !== state.captainId && p.id !== state.lieutenantId
      );
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#fb923c', fontSize: 15 }}>
            Emergency Navigator — Choose Replacement (Off-Duty Allowed, No Mutiny!)
          </strong>
          <div className="ftk-target-grid">
            {candidates.map((p) => (
              <button
                key={p.id}
                type="button"
                className="ftk-target-btn"
                onClick={() => handlers.onEmergencyNavigator(p.id)}
              >
                <strong>{p.name}</strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  {p.offDuty ? 'Off-Duty (Allowed)' : 'Active Duty'}
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 9. Captain Target Actions (Cabin Search, Flogging Target, Tongue, Feed Kraken, Mermaid, Telescope)
    const captainTargetMap: Partial<
      Record<
        FeedTheKrakenState['phase'],
        {
          title: string;
          desc: string;
          includeSelf?: boolean;
          filter?: (p: PlayerState) => boolean;
          onPick: (id: string) => void;
        }
      >
    > = {
      map_cabin_search: {
        title: 'Cabin Search — Secretly Inspect a Crewmate',
        desc: 'View their true faction privately in your Sea Bag. They become immune to Cult Conversion.',
        onPick: handlers.onCabinSearch,
      },
      map_flogging_target: {
        title: 'Flogging — Choose a Crewmate to Interrogate',
        desc: 'They must publicly prove ONE faction they do NOT belong to (and become immune to Cult Conversion).',
        onPick: handlers.onFloggingTarget,
      },
      map_tongue: {
        title: 'Off with the Tongue — Silence a Crewmate',
        desc: 'They can no longer speak aloud or become Captain for the rest of the voyage.',
        filter: (p) => !p.silenced,
        onPick: handlers.onOffWithTongue,
      },
      map_feed_kraken: {
        title: 'Feed the Kraken — Choose a Sacrifice (Even Yourself!)',
        desc: 'Throw 1 crewmate to the Kraken! Remember: if you sacrifice the Cult Leader, the Cult WINS instantly!',
        includeSelf: true,
        onPick: handlers.onFeedKraken,
      },
      nav_mermaid_target: {
        title: 'Mermaid — Grant Deep Sea Sight to Another Crewmate',
        desc: 'Your chosen crewmate secretly inspects up to 3 discarded navigation cards from the Deep Sea.',
        onPick: handlers.onMermaidTarget,
      },
      nav_telescope_target: {
        title: 'Telescope — Hand the Spyglass to Another Crewmate',
        desc: 'Your chosen crewmate secretly peeks at the top navigation card and keeps or discards it.',
        onPick: handlers.onTelescopeTarget,
      },
    };

    const capTargetSpec = captainTargetMap[state.phase];
    if (capTargetSpec) {
      if (!isCaptain) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f4d38c' }}>{capTargetSpec.title}</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              Waiting for Captain <strong>{getPlayer(state, state.captainId)?.name}</strong> to choose a target…
            </p>
          </div>
        );
      }
      const targets = getAlivePlayers(state).filter(
        (p) => (capTargetSpec.includeSelf || p.id !== state.captainId) && (!capTargetSpec.filter || capTargetSpec.filter(p))
      );
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <strong style={{ color: '#f4d38c', fontSize: 15 }}>{capTargetSpec.title}</strong>
            <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 3 }}>{capTargetSpec.desc}</div>
          </div>
          <div className="ftk-target-grid">
            {targets.map((p) => (
              <button
                key={p.id}
                type="button"
                className="ftk-target-btn"
                onClick={() => capTargetSpec.onPick(p.id)}
              >
                <strong>
                  {p.name}
                  {p.id === viewer.id ? ' (You)' : ''}
                </strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  🔫 {p.guns}
                  {p.floggedNotFaction ? ` • Not ${FACTION_META[p.floggedNotFaction].name}` : ''}
                  {p.immuneToConversion ? ' • Immune' : ''}
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    // 10. Flogging Reveal (target chooses truthful "I am NOT a ...")
    if (state.phase === 'map_flogging_reveal') {
      const target = getPlayer(state, state.pendingActorId);
      if (state.pendingActorId !== viewer.id) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#fde047' }}>Flogging at the Mast!</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              <strong>{target?.name}</strong> is choosing which faction to publicly disprove…
            </p>
          </div>
        );
      }
      const legal = getLegalFloggingChoices(viewer);
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#fde047', fontSize: 15 }}>
            You Are Being Flogged — Publicly Disprove One Faction
          </strong>
          <div style={{ fontSize: 12.5, color: '#cbd5e1' }}>
            You must tell the truth! Choose one faction you do <strong>NOT</strong> belong to:
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {(['sailor', 'pirate', 'cult'] as Faction[]).map((f) => {
              const allowed = legal.includes(f);
              return (
                <button
                  key={f}
                  type="button"
                  className={`ftk-btn ${f === 'sailor' ? 'is-sailor' : f === 'pirate' ? 'is-danger' : 'is-cult'}`}
                  disabled={!allowed}
                  title={allowed ? `Prove you are NOT a ${FACTION_META[f].name}` : 'You belong to this faction'}
                  onClick={() => handlers.onFloggingReveal(f)}
                >
                  “I am NOT a {FACTION_META[f].name}!”
                  {!allowed ? ' (Your Faction)' : ''}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 11. Telescope Decide
    if (state.phase === 'nav_telescope_decide') {
      const actor = getPlayer(state, state.pendingActorId);
      if (state.pendingActorId !== viewer.id || !state.telescopeCard) {
        return (
          <div className="ftk-panel">
            <strong style={{ color: '#f87171' }}>Telescope Sighting</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#cbd5e1' }}>
              <strong>{actor?.name}</strong> is secretly peeking at the top card of the Navigation Deck…
            </p>
          </div>
        );
      }
      const card = state.telescopeCard;
      return (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#f4d38c', fontSize: 15 }}>
            Telescope — Top Card of the Navigation Deck
          </strong>
          <div className={`ftk-nav-card color-${card.color}`} style={{ maxWidth: 260 }}>
            <div className="ftk-nav-card-art">
              <img src={navArt(card)} alt={card.title} draggable={false} />
            </div>
            <div className="ftk-nav-card-body">
              <strong>{card.title}</strong>
              <span style={{ fontSize: 12, color: '#cbd5e1' }}>{card.description}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ftk-btn is-gold" onClick={() => handlers.onTelescopeDecide(true)}>
              Keep on Top of Deck
            </button>
            <button type="button" className="ftk-btn is-danger" onClick={() => handlers.onTelescopeDecide(false)}>
              Discard to Deep Sea
            </button>
          </div>
        </div>
      );
    }

    // 12. Cult Rituals (ONLY Cult Leader sees controls; everyone else sees Eyes Closed veil!)
    if (
      state.phase === 'ritual_conversion' ||
      state.phase === 'ritual_guns_stash' ||
      state.phase === 'ritual_cult_search'
    ) {
      if (!isCultLeader) {
        return (
          <div
            className="ftk-panel"
            style={{
              textAlign: 'center',
              padding: 18,
              borderColor: 'rgba(250, 204, 21, 0.55)',
              background: 'rgba(28, 22, 10, 0.92)',
            }}
          >
            <img
              src={FTK_ASSETS.pieces.kraken}
              alt="Cult Ritual"
              className="ftk-piece-ico is-lg"
              style={{ width: 48, height: 48, marginBottom: 6 }}
            />
            <div style={{ fontWeight: 800, fontSize: 16, color: '#fde047' }}>
              Cult Ritual in Progress — Keep Your Eyes Closed!
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: '#e2e8f0' }}>
              The Cult Leader is secretly performing <strong>{state.activeRitual?.title ?? 'a dark ritual'}</strong>{' '}
              on their phone. Check your Sea Bag once the ritual finishes!
            </p>
          </div>
        );
      }

      if (state.phase === 'ritual_conversion') {
        const targets = getEligibleConversionTargets(state);
        return (
          <div className="ftk-panel" style={{ borderColor: '#facc15', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ color: '#fde047', fontSize: 15 }}>
              Cult Leader Ritual — Secretly Convert 1 Crewmate!
            </strong>
            <div style={{ fontSize: 12.5, color: '#e2e8f0' }}>
              Choose an unconverted, non-immune crewmate to join the Cult of the Kraken:
            </div>
            <div className="ftk-target-grid">
              {targets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="ftk-target-btn"
                  onClick={() => handlers.onRitualConvert(p.id)}
                >
                  <strong>Convert {p.name}</strong>
                  <span style={{ fontSize: 11, color: '#fde68a' }}>
                    🔫 {p.guns} {p.silenced ? '• Silenced' : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      }

      if (state.phase === 'ritual_guns_stash') {
        const alive = getAlivePlayers(state);
        const spent = Object.values(stashAlloc).reduce((s, n) => s + n, 0);
        const remaining = 3 - spent;
        return (
          <div className="ftk-panel" style={{ borderColor: '#facc15', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ color: '#fde047', fontSize: 15 }}>
              The Cult’s Guns Stash — Distribute 3 Hidden Guns ({remaining} left)
            </strong>
            <div className="ftk-target-grid ftk-stash-grid">
              {alive.map((p) => {
                const count = stashAlloc[p.id] ?? 0;
                return (
                  <div
                    key={p.id}
                    className="ftk-pick-cell"
                    style={{
                      padding: 9,
                      borderRadius: 10,
                      border: '1px solid rgba(250,204,21,0.35)',
                      background: 'rgba(14, 22, 33, 0.92)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>
                      {p.name} {p.faction === 'cult' ? '🐙' : ''}
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="ftk-btn is-sm"
                        disabled={count <= 0}
                        onClick={() => setStashAlloc((prev) => ({ ...prev, [p.id]: Math.max(0, count - 1) }))}
                      >
                        −
                      </button>
                      <strong style={{ minWidth: 24, textAlign: 'center', color: '#fde047' }}>+{count}</strong>
                      <button
                        type="button"
                        className="ftk-btn is-sm"
                        disabled={remaining <= 0}
                        onClick={() => setStashAlloc((prev) => ({ ...prev, [p.id]: count + 1 }))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="ftk-btn is-cult"
              disabled={remaining !== 0}
              onClick={() => handlers.onRitualGunsStash(stashAlloc)}
            >
              Confirm Secret Gun Distribution
            </button>
          </div>
        );
      }

      // ritual_cult_search
      const bridgeIds = Array.from(
        new Set([state.captainId, state.lieutenantId, state.navigatorId].filter((x): x is string => Boolean(x)))
      );
      return (
        <div className="ftk-panel" style={{ borderColor: '#facc15', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#fde047', fontSize: 15 }}>
            Cult Cabin Search — Bridge Crew Exposed!
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            {bridgeIds.map((id) => {
              const pl = getPlayer(state, id);
              if (!pl) return null;
              return (
                <div
                  key={id}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    background: FACTION_META[pl.faction].bg,
                    border: `1px solid ${FACTION_META[pl.faction].color}`,
                  }}
                >
                  <div style={{ fontWeight: 800 }}>{pl.name}</div>
                  <div style={{ fontSize: 12.5, color: FACTION_META[pl.faction].color, fontWeight: 700 }}>
                    {ROLE_META[pl.role].name}
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className="ftk-btn is-cult" onClick={handlers.onRitualCultSearchDone}>
            Complete Ritual &amp; Open Eyes
          </button>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="ftk-action-deck" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SecretSeaBagCard state={state} viewer={viewer} defaultHidden={defaultRoleHidden} />
      {renderPhaseBody()}
    </div>
  );
};
