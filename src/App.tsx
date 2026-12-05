import React, { useEffect, useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import {
  fetchRoomState,
  GameType,
  getGameTypeFromUrl,
  getRoomCodeFromUrl,
  setUrlParams,
} from './engine/lanSync';
import { SpiritIslandApp } from './SpiritIslandApp';
import { TagTeamApp } from './tagteam/TagTeamApp';
import { ToyBattleApp } from './toybattle/ToyBattleApp';

class GameErrorBoundary extends React.Component<
  { onReset: () => void; children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { onReset: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="setup-screen">
          <div
            className="dash-card-panel"
            style={{ maxWidth: 520, padding: 24, textAlign: 'center', marginTop: 60 }}
          >
            <h2 className="font-display" style={{ color: '#fda4af', margin: '0 0 8px' }}>
              Something Went Wrong
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
              {this.state.error.message}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ error: null });
                this.props.onReset();
              }}
            >
              Return to Game Hub
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const [activeGame, setActiveGame] = useState<GameType | null>(() =>
    getGameTypeFromUrl()
  );
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() =>
    getRoomCodeFromUrl()
  );

  // If opened with ?room=CODE without ?game=, auto-detect which game that room is playing!
  useEffect(() => {
    if (activeGame || !pendingRoomCode) return;
    let alive = true;
    fetchRoomState(pendingRoomCode).then((data) => {
      if (!alive || !data) return;
      setActiveGame(data.gameType || 'spirit-island');
    });
    return () => {
      alive = false;
    };
  }, [activeGame, pendingRoomCode]);

  const handleSelectGame = (game: GameType, roomId?: string | null) => {
    const code = roomId ?? null;
    setPendingRoomCode(code);
    setActiveGame(game);
    setUrlParams(game, code);
  };

  const handleBackHome = () => {
    setActiveGame(null);
    setPendingRoomCode(null);
    setUrlParams(null, null);
  };

  return (
    <GameErrorBoundary onReset={handleBackHome}>
      {activeGame === 'spirit-island' ? (
        <SpiritIslandApp
          initialRoomCode={pendingRoomCode}
          onBackHome={handleBackHome}
        />
      ) : activeGame === 'tag-team' ? (
        <TagTeamApp
          initialRoomCode={pendingRoomCode}
          onBackHome={handleBackHome}
        />
      ) : activeGame === 'toy-battle' ? (
        <ToyBattleApp
          initialRoomCode={pendingRoomCode}
          onBackHome={handleBackHome}
        />
      ) : (
        <HomeScreen onSelectGame={handleSelectGame} />
      )}
    </GameErrorBoundary>
  );
};

export default App;
