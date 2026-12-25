import React from 'react';
import { BookOpen, Gamepad2, Map as MapIcon, ScrollText, Smartphone, Trophy, Wifi, WifiOff } from 'lucide-react';
import { ActionPromptPanel } from './ActionPromptPanel';
import { getGoldTokenAsset, getSilverTokenAsset, getTwistCardUrl } from './assets';
import { getRacerDef, getTrackDef, getTwistDef } from './data';
import { getPlayer, getRacerCards, getStandings, isSittingOutFinale } from './engine';
import type { HopFrame } from './racerHops';
import { SeatClaimPanel } from './SeatClaimPanel';
import { StadiumTrackBoard } from './StadiumTrackBoard';
import type {
  ActiveRacer,
  MagicalAthleteAction,
  MagicalAthleteState,
  RacerId,
  TrackSpace,
} from './types';

interface PhoneControllerViewProps {
  state: MagicalAthleteState;
  roomId: string | null;
  connected: boolean;
  viewerId: string | null;
  seatOwners: Record<string, string>;
  onClaimSeat: (playerId: string, force?: boolean) => void;
  onSwitchToScreen: () => void;
  onLeave: () => void;
  onAction: (action: MagicalAthleteAction) => void;
  onInspectRacer: (...racerIds: RacerId[]) => void;
  onInspectSpace: (space: TrackSpace, racers: ActiveRacer[]) => void;
  onOpenRules: () => void;
  /** Racers mid-move, for the hop animation on the Track tab. */
  hops?: HopFrame | null;
  tab: PhoneTab;
  onTab: (tab: PhoneTab) => void;
  /** A die is landing or a racer is hopping: action buttons wait. */
  settling: boolean;
  /** The die is still in the air: nothing here may show its result yet. */
  tumbling: boolean;
  /** Log entries to show: a roll and its move are held back until they have played out. */
  log: MagicalAthleteState['log'];
  /** No TV or iPad in this room: the Play tab also shows the track, twists and latest events. */
  boardless: boolean;
  onOpenLog: () => void;
}

export type PhoneTab = 'play' | 'track' | 'scores';

/**
 * Handheld Phone Controller (?game=magical-athlete&room=CODE&view=phone)
 * Zero horizontal scroll at 375x812; keeps secret picks private from the iPad/TV screen.
 */
export const PhoneControllerView: React.FC<PhoneControllerViewProps> = ({
  state,
  roomId,
  connected,
  viewerId,
  seatOwners,
  onClaimSeat,
  onSwitchToScreen,
  onLeave,
  onAction,
  onInspectRacer,
  onInspectSpace,
  onOpenRules,
  hops = null,
  tab,
  onTab: setTab,
  settling,
  tumbling,
  log,
  boardless,
  onOpenLog,
}) => {
  const viewer = getPlayer(state, viewerId);
  const track = getTrackDef(state.trackId);
  const standings = getStandings(state);

  return (
    <div className={`ma-phone-shell${tumbling ? ' is-tumbling' : ''}`}>
      <div className="ma-phone-head">
        <div>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="ma-pill is-phone">
              <Smartphone size={11} /> PHONE
            </span>
            {roomId && (
              <span className="ma-pill">
                {connected ? <Wifi size={11} color="#4ade80" /> : <WifiOff size={11} color="#f87171" />} {roomId}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 3 }}>
            Race {state.raceNumber}/{state.totalRaces} • <strong>{track.name}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="ma-btn is-sm" onClick={onOpenRules} aria-label="Open Rules">
            <BookOpen size={13} />
          </button>
          <button type="button" className="ma-btn is-sm" onClick={onSwitchToScreen}>
            {boardless ? 'Full Table' : 'Board'}
          </button>
          <button type="button" className="ma-btn is-sm" onClick={onLeave}>
            Exit
          </button>
        </div>
      </div>

      {!viewer ? (
        <SeatClaimPanel state={state} seatOwners={seatOwners} onClaimSeat={onClaimSeat} />
      ) : (
        <>
          <div className="ma-phone-player-bar" style={{ borderColor: viewer.color }}>
            <strong>{viewer.emblem} {viewer.name}</strong>
            <span className="ma-pill is-gold">
              {viewer.bronzePoints + viewer.trophies.reduce((a, t) => a + t.points, 0)} pts
            </span>
          </div>

          <div className="ma-phone-tabs" role="tablist" aria-label="Phone controller views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'play'}
              className={`ma-phone-tab${tab === 'play' ? ' is-active' : ''}`}
              onClick={() => setTab('play')}
            >
              <Gamepad2 size={14} /> Play
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'track'}
              className={`ma-phone-tab${tab === 'track' ? ' is-active' : ''}`}
              onClick={() => setTab('track')}
            >
              <MapIcon size={14} /> Track
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'scores'}
              className={`ma-phone-tab${tab === 'scores' ? ' is-active' : ''}`}
              onClick={() => setTab('scores')}
            >
              <Trophy size={14} /> Scores
            </button>
          </div>

          {tab === 'play' && boardless && state.activeRacers.length > 0 && (
            <StadiumTrackBoard
              state={state}
              hops={hops}
              compact
              onInspectSpace={onInspectSpace}
              onInspectRacer={(r) => onInspectRacer(...getRacerCards(state, r))}
            />
          )}

          {tab === 'play' && (
            <fieldset className="ma-settle" disabled={settling}>
              <ActionPromptPanel
                state={state}
                viewerId={viewer.id}
                onAction={onAction}
                onInspectRacer={onInspectRacer}
                compact
              />
            </fieldset>
          )}

          {tab === 'play' && boardless && state.activeTwists.map((tid, idx) => {
            const twist = getTwistDef(tid);
            return (
              <div key={`${tid}-${idx}`} className="ma-panel ma-phone-twist" style={{ borderColor: twist.accentColor }}>
                <img src={getTwistCardUrl(tid)} alt="" />
                <div>
                  <strong>{twist.name}</strong>
                  <div>{twist.fullText}</div>
                </div>
              </div>
            );
          })}

          {tab === 'play' && boardless && log.length > 0 && (
            <div className="ma-panel ma-phone-log">
              <div className="ma-phone-log-head">
                <strong>Latest</strong>
                <button type="button" className="ma-btn is-sm" onClick={onOpenLog}>
                  <ScrollText size={13} /> Full Log
                </button>
              </div>
              {log.slice(-4).reverse().map((entry) => (
                <div key={entry.id} className={`ma-log-item is-${entry.kind}`}>{entry.text}</div>
              ))}
            </div>
          )}

          {tab === 'track' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <StadiumTrackBoard
                state={state}
                hops={hops}
                compact
                onInspectSpace={onInspectSpace}
                onInspectRacer={(r) => onInspectRacer(...getRacerCards(state, r))}
              />
              <div className="ma-panel" style={{ fontSize: 12, color: '#cbd5e1', padding: '8px 10px' }}>
                Tap any space or standee on the track to inspect its rule!
              </div>
            </div>
          )}

          {tab === 'scores' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="ma-panel" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ color: '#fde047', fontSize: 13 }}>Tournament Standings</strong>
                {standings.map((p, idx) => (
                  <div key={p.id} className="ma-standing-row" style={{ borderLeftColor: p.color }}>
                    <span>
                      <strong>#{idx + 1}</strong> {p.emblem} {p.name}
                    </span>
                    <span className="ma-standing-pts">
                      {p.trophies.map((t) => (
                        <img
                          key={`t-${t.race}-${t.place}`}
                          src={t.place === 1 ? getGoldTokenAsset(t.points) : getSilverTokenAsset(t.points)}
                          alt={t.place === 1 ? 'Gold' : 'Silver'}
                          className="ma-tok-mini"
                        />
                      ))}
                      <strong>{p.totalPoints} pts</strong>
                    </span>
                  </div>
                ))}
              </div>

              {state.activeRacers.length > 0 && (
                <div className="ma-panel" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ color: '#fde047', fontSize: 13 }}>Racers on Track</strong>
                  {state.activeRacers.map((r) => {
                    const def = getRacerDef(r.racerId);
                    const cards = getRacerCards(state, r);
                    const power = getRacerDef(cards[0]);
                    return (
                      <button
                        key={r.instanceId}
                        type="button"
                        className="ma-phone-racer-row"
                        onClick={() => onInspectRacer(...cards)}
                      >
                        <div>
                          <strong>{def.name}{power !== def && ` with ${power.name}'s power`}</strong>{' '}
                          <span style={{ color: '#94a3b8', fontSize: 11 }}>
                            ({getPlayer(state, r.ownerId)?.name}) • Sp {r.space}
                            {r.eliminated
                              ? isSittingOutFinale(state, r)
                                ? ' • SITS OUT'
                                : ' • OUT'
                              : r.tripped
                              ? ' • TRIP'
                              : ''}
                          </span>
                          <div style={{ fontSize: 11, color: '#cbd5e1' }}>{power.shortText}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
