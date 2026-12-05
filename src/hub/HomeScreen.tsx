import React, { useEffect, useState } from 'react';
import { Compass, Play, Radio, Users, Wifi } from 'lucide-react';
import { GAME_REGISTRY, getGameById } from '../games/registry';
import { ActiveRoomSummary, fetchActiveRooms, GameType } from './lanSync';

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
      <div className="setup-container" style={{ maxWidth: 1020 }}>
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

        {/* Live LAN Rooms across ALL registered games */}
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
                const mod = getGameById(r.gameType);
                const gameBadge = mod?.shortBadge ?? r.gameType.toUpperCase();
                const badgeBg = mod?.badgeBg ?? 'rgba(148, 163, 184, 0.22)';
                const badgeColor = mod?.badgeColor ?? '#cbd5e1';
                const turnLabel = mod?.turnLabel ?? 'Turn';
                const sep = mod?.playersSeparator ?? ', ';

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
                          : `${turnLabel} ${r.turn}`}{' '}
                        • {r.playersSummary.join(sep)}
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

        {/* Registry-Driven Game Cards Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 18,
          }}
        >
          {GAME_REGISTRY.map((game) => {
            const Icon = game.icon;
            return (
              <div
                key={game.id}
                className="setup-player-card"
                style={{
                  padding: 22,
                  borderColor: game.cardBorder,
                  background: game.cardGradient,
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
                      background: game.badgeBg,
                      color: game.badgeColor,
                    }}
                  >
                    <Icon size={12} /> {game.category}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Users size={13} /> {game.playersLabel}
                  </span>
                </div>

                <div>
                  <h2
                    className="font-display"
                    style={{ margin: '0 0 6px', fontSize: 26, color: game.titleColor }}
                  >
                    {game.name}
                  </h2>
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {game.description}
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {game.features.map((feat) => (
                    <span key={feat} className="metric-chip">
                      {feat}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className={`btn ${game.ctaClass}`}
                  style={{ marginTop: 'auto', padding: '11px 18px', fontSize: 14.5 }}
                  onClick={() => onSelectGame(game.id, null)}
                >
                  {game.id === 'spirit-island' ? <Play size={15} /> : <Icon size={15} />}{' '}
                  {game.ctaLabel}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
