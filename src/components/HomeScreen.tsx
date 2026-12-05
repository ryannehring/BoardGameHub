import React, { useEffect, useState } from 'react';
import {
  Castle,
  Compass,
  Flame,
  Play,
  Radio,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  GameType,
} from '../engine/lanSync';

interface HomeScreenProps {
  onSelectGame: (game: GameType, roomId?: string | null) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onSelectGame }) => {
  const [rooms, setRooms] = useState<ActiveRoomSummary[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const list = await fetchActiveRooms();
      if (alive) setRooms(list);
    };
    load();
    const timer = setInterval(load, 3500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="setup-screen">
      <div className="setup-container" style={{ maxWidth: 980 }}>
        <div className="setup-hero" style={{ marginBottom: 26 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '4px 12px',
              borderRadius: 99,
              background: 'rgba(232, 193, 112, 0.14)',
              border: '1px solid rgba(232, 193, 112, 0.4)',
              color: 'var(--gold-bright)',
              fontSize: 11.5,
              fontWeight: 700,
              letterSpacing: '0.1em',
              marginBottom: 10,
            }}
          >
            <Compass size={13} /> LAN TABLETOP ARCADE
          </div>
          <h1 style={{ fontSize: 42 }}>BOARD GAME HUB</h1>
          <p style={{ fontSize: 15 }}>
            Choose a board game to play solo, local pass-and-play, or live across devices on your network.
          </p>
        </div>

        {/* Live LAN Rooms across ALL games */}
        {rooms.length > 0 && (
          <div
            className="dash-card-panel"
            style={{
              marginBottom: 22,
              padding: '14px 18px',
              borderColor: 'rgba(52, 211, 153, 0.55)',
              background: 'rgba(6, 78, 59, 0.24)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                fontWeight: 700,
                color: '#6ee7b7',
                letterSpacing: '0.07em',
                marginBottom: 10,
              }}
            >
              <Radio size={15} /> LIVE LAN ROOMS ON YOUR NETWORK
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {rooms.map((r) => {
                const isTag = r.gameType === 'tag-team';
                const isToy = r.gameType === 'toy-battle';
                const gameBadge = isTag
                  ? 'TAG TEAM'
                  : isToy
                  ? 'TOY BATTLE'
                  : 'SPIRIT ISLAND';
                const badgeBg = isTag
                  ? 'rgba(251, 146, 60, 0.22)'
                  : isToy
                  ? 'rgba(74, 222, 128, 0.22)'
                  : 'rgba(56, 189, 248, 0.22)';
                const badgeColor = isTag
                  ? '#fdba74'
                  : isToy
                  ? '#86efac'
                  : '#7dd3fc';
                return (
                  <div
                    key={r.roomId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 14px',
                      borderRadius: 9,
                      background: 'rgba(9, 17, 26, 0.72)',
                      border: '1px solid rgba(52, 211, 153, 0.3)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 5,
                          background: badgeBg,
                          color: badgeColor,
                        }}
                      >
                        {gameBadge}
                      </span>
                      <strong style={{ color: 'var(--gold-bright)', letterSpacing: '0.05em' }}>
                        ROOM: {r.roomId}
                      </strong>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {r.phase === 'lobby'
                          ? 'Lobby Open'
                          : isTag
                          ? `Round ${r.turn}`
                          : `Turn ${r.turn}`}{' '}
                        • {r.playersSummary.join(isTag || isToy ? ' vs ' : ', ')}
                      </span>
                      <span style={{ fontSize: 11, color: '#6ee7b7', fontWeight: 700 }}>
                        ({r.connectedClients} online)
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      onClick={() => onSelectGame(r.gameType, r.roomId)}
                    >
                      <Wifi size={13} />{' '}
                      {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Three Featured Game Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 18,
          }}
        >
          {/* Card 1: Spirit Island */}
          <div
            className="setup-player-card"
            style={{
              padding: 22,
              borderColor: 'rgba(56, 189, 248, 0.45)',
              background:
                'radial-gradient(circle at 80% 10%, rgba(14, 165, 233, 0.16) 0%, #101c2a 60%)',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: 'rgba(56, 189, 248, 0.18)',
                  color: '#7dd3fc',
                }}
              >
                <Flame size={12} /> CO-OP STRATEGY
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={13} /> 1–4 Players
              </span>
            </div>

            <div>
              <h2
                className="font-display"
                style={{ margin: '0 0 6px', fontSize: 26, color: 'var(--gold-bright)' }}
              >
                Spirit Island
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Defend your island from colonial Invaders as elemental Spirits! Grow your Presence across modular boards A–D, draft Minor &amp; Major Powers, unleash Elemental Innates, and drive the Invaders out in terror.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
              <span className="metric-chip">6 Official Spirits</span>
              <span className="metric-chip">36 Minor • 22 Major • 15 Fear</span>
              <span className="metric-chip">Official Card Art</span>
              <span className="metric-chip">LAN Lobby &amp; Seat Lock</span>
            </div>

            <button
              type="button"
              className="btn btn-accent"
              style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14.5 }}
              onClick={() => onSelectGame('spirit-island', null)}
            >
              <Play size={15} /> Play Spirit Island
            </button>
          </div>

          {/* Card 2: Tag Team */}
          <div
            className="setup-player-card"
            style={{
              padding: 22,
              borderColor: 'rgba(251, 146, 60, 0.5)',
              background:
                'radial-gradient(circle at 80% 10%, rgba(249, 115, 22, 0.18) 0%, #101c2a 60%)',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: 'rgba(251, 146, 60, 0.2)',
                  color: '#fdba74',
                }}
              >
                <Swords size={12} /> AUTO-BATTLER DUEL
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={13} /> 2 Players / vs AI
              </span>
            </div>

            <div>
              <h2
                className="font-display"
                style={{ margin: '0 0 6px', fontSize: 26, color: '#fb923c' }}
              >
                Tag Team
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Draft a duo of legendary Fighters in this fast-paced deck-programming brawler! Never shuffle your deck—secretly slide 1 new card into your exact turn order each round to block combos, build Power Cubes, and score a Knockout.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
              <span className="metric-chip">12 Official Fighters • 120 Cards</span>
              <span className="metric-chip">Official Card Art</span>
              <span className="metric-chip">LAN 2P / Local / AI</span>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14.5 }}
              onClick={() => onSelectGame('tag-team', null)}
            >
              <Swords size={15} /> Play Tag Team
            </button>
          </div>

          {/* Card 3: Toy Battle */}
          <div
            className="setup-player-card"
            style={{
              padding: 22,
              borderColor: 'rgba(74, 222, 128, 0.5)',
              background:
                'radial-gradient(circle at 80% 10%, rgba(34, 197, 94, 0.18) 0%, #101c2a 60%)',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 99,
                  background: 'rgba(74, 222, 128, 0.2)',
                  color: '#86efac',
                }}
              >
                <Castle size={12} /> AREA CONTROL DUEL
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={13} /> 2 Players / vs AI
              </span>
            </div>

            <div>
              <h2
                className="font-display"
                style={{ margin: '0 0 6px', fontSize: 26, color: '#4ade80' }}
              >
                Toy Battle
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Command a 24-tile army of living toys across connected supply lines! Deploy Skully, Cap’n, Jumbo, Hook, XB-42, Star, Roxy, and Kwak the Viking Ducky to surround Medal Regions or storm the enemy HQ.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
              <span className="metric-chip">3 Terrains</span>
              <span className="metric-chip">8 Toy Troops (1–7 &amp; ★)</span>
              <span className="metric-chip">LAN 2P / Local / AI</span>
            </div>

            <button
              type="button"
              className="btn btn-success"
              style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14.5 }}
              onClick={() => onSelectGame('toy-battle', null)}
            >
              <Castle size={15} /> Play Toy Battle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
