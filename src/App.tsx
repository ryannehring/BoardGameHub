import React, { Suspense, useEffect, useState } from 'react';
import { GAME_IDS, getGameById } from './games/registry';
import { GameErrorBoundary } from './hub/GameErrorBoundary';
import { HomeScreen } from './hub/HomeScreen';
import { RotateHint } from './hub/RotateHint';
import {
  fetchRoomState,
  GameType,
  getGameTypeFromUrl,
  getRoomCodeFromUrl,
  setUrlParams,
} from './hub/lanSync';
import { setViewModeParam, type JackboxViewMode } from './hub/lanNetwork';

const GameLoadingFallback: React.FC = () => (
  <div className="setup-screen">
    <div
      className="dash-card-panel"
      style={{ padding: '22px 32px', marginTop: 80, textAlign: 'center' }}
    >
      <div className="font-display" style={{ fontSize: 18, color: 'var(--gold-bright)' }}>
        Loading Game...
      </div>
    </div>
  </div>
);

export const App: React.FC = () => {
  const [activeGameId, setActiveGameId] = useState<GameType | null>(() =>
    getGameTypeFromUrl(GAME_IDS)
  );
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(() =>
    getRoomCodeFromUrl()
  );

  // If opened with ?room=CODE without ?game=, auto-detect the room's game from the LAN server
  useEffect(() => {
    if (activeGameId || !pendingRoomCode) return;
    let alive = true;
    fetchRoomState(pendingRoomCode).then((data) => {
      if (!alive || !data) return;
      if (getGameById(data.gameType)) {
        setActiveGameId(data.gameType);
      }
    });
    return () => {
      alive = false;
    };
  }, [activeGameId, pendingRoomCode]);

  const handleSelectGame = (
    game: GameType,
    roomId?: string | null,
    view?: JackboxViewMode | null
  ) => {
    const code = roomId ?? null;
    setPendingRoomCode(code);
    setUrlParams(game, code);
    setViewModeParam(view ?? null);
    setActiveGameId(game);
  };

  const handleBackHome = () => {
    setActiveGameId(null);
    setPendingRoomCode(null);
    setUrlParams(null, null);
    setViewModeParam(null);
  };

  const activeModule = getGameById(activeGameId);

  return (
    <GameErrorBoundary onReset={handleBackHome}>
      {activeModule ? (
        <Suspense fallback={<GameLoadingFallback />}>
          <activeModule.Component
            initialRoomCode={pendingRoomCode}
            onBackHome={handleBackHome}
          />
          {activeModule.phoneOrientation === 'landscape' && <RotateHint gameName={activeModule.name} />}
        </Suspense>
      ) : (
        <HomeScreen onSelectGame={handleSelectGame} />
      )}
    </GameErrorBoundary>
  );
};

export default App;
