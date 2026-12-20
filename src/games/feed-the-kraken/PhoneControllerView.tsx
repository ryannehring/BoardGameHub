import React, { useState } from 'react';
import { BookOpen, Compass, Map as MapIcon, Smartphone, Users, Wifi, WifiOff } from 'lucide-react';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { FTK_ASSETS } from './assets';
import { FACTION_META, getMapNode } from './data';
import { getPlayer } from './engine';
import { PlayerActionDeck, type PlayerActionHandlers } from './PlayerActionDeck';
import { VoyageBoard } from './VoyageBoard';
import type { FeedTheKrakenState, MapNode } from './types';

interface PhoneControllerViewProps {
  state: FeedTheKrakenState;
  roomId: string | null;
  connected: boolean;
  viewerId: string | null;
  seatOwners: Record<string, string>;
  onClaimSeat: (playerId: string, force?: boolean) => void;
  onSwitchToTv: () => void;
  onLeave: () => void;
  onInspectNode: (node: MapNode) => void;
  /** Opens the rules guide; offered as a header button on phones, where there is no menu or hotkey. */
  onOpenRules?: () => void;
  handlers: PlayerActionHandlers;
}

export const PhoneControllerView: React.FC<PhoneControllerViewProps> = ({
  state,
  roomId,
  connected,
  viewerId,
  seatOwners,
  onClaimSeat,
  onSwitchToTv,
  onLeave,
  onInspectNode,
  onOpenRules,
  handlers,
}) => {
  const [tab, setTab] = useState<'controls' | 'chart' | 'crew'>('controls');
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const currentNode = getMapNode(state.journey, state.shipNodeId);
  const viewer = getPlayer(state, viewerId);

  return (
    <div className="ftk-phone-shell">
      {/* Compact Phone Status Header */}
      <div
        className="ftk-panel ftk-phone-head"
        style={{
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div className="ftk-phone-head-info" style={{ minWidth: 0 }}>
          <div className="ftk-phone-head-pills" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="ftk-pill is-phone" style={{ fontSize: 10.5 }}>
              <Smartphone size={11} /> PHONE HANDSET
            </span>
            {roomId && (
              <span className="ftk-pill" style={{ fontSize: 10.5 }}>
                {connected ? <Wifi size={11} color="#4ade80" /> : <WifiOff size={11} color="#f87171" />}{' '}
                {roomId}
              </span>
            )}
          </div>
          <div className="ftk-phone-head-where" style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4 }}>
            Round <strong>{state.round}</strong> • <em>The Instabil</em> at <strong>{currentNode.name}</strong>
          </div>
        </div>

        <div className="ftk-phone-head-actions" style={{ display: 'flex', gap: 5 }}>
          {(isPhone || isTouch) && onOpenRules && (
            <button type="button" className="ftk-btn is-sm" onClick={onOpenRules} aria-label="Open the rules guide">
              <BookOpen size={14} /> Rules
            </button>
          )}
          <button type="button" className="ftk-btn is-sm" onClick={onSwitchToTv} title="Switch to TV Board Screen">
            TV View
          </button>
          <button type="button" className="ftk-btn is-sm" onClick={onLeave}>
            Exit
          </button>
        </div>
      </div>

      {/* Seat Claim Screen if Phone Reconnected Without Seat */}
      {!viewer ? (
        <div className="ftk-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ color: '#f4d38c', fontSize: 15 }}>Claim Your Crew Seat</strong>
          <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1' }}>
            Tap your name below to reconnect your phone controller to your secret Sea Bag:
          </p>
          <div className="ftk-target-grid">
            {state.players
              .filter((p) => !p.isAi)
              .map((p) => {
                const taken = Boolean(seatOwners[p.id]);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="ftk-target-btn"
                    onClick={() => onClaimSeat(p.id, true)}
                  >
                    <strong>{p.name}</strong>
                    <span style={{ fontSize: 11, color: taken ? '#fde68a' : '#86efac' }}>
                      {taken ? 'Reclaim Seat' : 'Open Seat'}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Navigation Tabs */}
          <div className="ftk-phone-tabs" role="tablist" aria-label="Phone controller views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'controls'}
              className={`ftk-phone-tab${tab === 'controls' ? ' is-active' : ''}`}
              onClick={() => setTab('controls')}
            >
              <Compass size={14} /> Hand &amp; Actions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'chart'}
              className={`ftk-phone-tab${tab === 'chart' ? ' is-active' : ''}`}
              onClick={() => setTab('chart')}
            >
              <MapIcon size={14} /> Sea Chart
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'crew'}
              className={`ftk-phone-tab${tab === 'crew' ? ' is-active' : ''}`}
              onClick={() => setTab('crew')}
            >
              <Users size={14} /> Crew ({state.players.length})
            </button>
          </div>

          {tab === 'controls' && (
            <PlayerActionDeck
              state={state}
              viewerId={viewer.id}
              handlers={handlers}
              defaultRoleHidden={true}
            />
          )}

          {tab === 'chart' && (
            <div className="ftk-phone-chart-tab" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <VoyageBoard state={state} onInspectNode={onInspectNode} />
              <div className="ftk-panel" style={{ fontSize: 12, color: '#cbd5e1' }}>
                {isPhone
                  ? 'Tap the chart to enlarge it, then tap any sea space or harbor to inspect its outgoing lanes & map action.'
                  : 'Tap any sea space or harbor on the chart to inspect its outgoing lanes & map action.'}
              </div>
            </div>
          )}

          {tab === 'crew' && (
            <div className="ftk-phone-crew-tab" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {state.players.map((p) => (
                <div
                  key={p.id}
                  className={`ftk-seat-card${p.id === state.captainId ? ' is-captain' : ''}${
                    p.overboard ? ' is-overboard' : ''
                  }`}
                >
                  <div className="ftk-seat-head">
                    <span className="ftk-seat-name">
                      {p.name}
                      {p.id === viewer.id ? ' (You)' : ''}
                    </span>
                    <span className="ftk-pill" style={{ fontSize: 11 }}>
                      <img src={FTK_ASSETS.pieces.gun} alt="Guns" className="ftk-piece-ico is-sm" /> {p.guns}
                    </span>
                  </div>
                  <div className="ftk-seat-badges">
                    {p.id === state.captainId && <span className="ftk-status-tag role-cap">Captain</span>}
                    {p.id === state.lieutenantId && <span className="ftk-status-tag role-lt">Lieutenant</span>}
                    {p.id === state.navigatorId && <span className="ftk-status-tag role-nav">Navigator</span>}
                    {p.offDuty && <span className="ftk-status-tag is-offduty">Off-Duty</span>}
                    {p.silenced && <span className="ftk-status-tag is-silenced">Silenced</span>}
                    {p.overboard && <span className="ftk-status-tag is-silenced">Overboard</span>}
                    {p.floggedNotFaction && (
                      <span className="ftk-status-tag is-flogged">
                        Not {FACTION_META[p.floggedNotFaction].name}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
