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

  if (activeGame === 'spirit-island') {
    return (
      <SpiritIslandApp
        initialRoomCode={pendingRoomCode}
        onBackHome={handleBackHome}
      />
    );
  }

  if (activeGame === 'tag-team') {
    return (
      <TagTeamApp
        initialRoomCode={pendingRoomCode}
        onBackHome={handleBackHome}
      />
    );
  }

  if (activeGame === 'toy-battle') {
    return (
      <ToyBattleApp
        initialRoomCode={pendingRoomCode}
        onBackHome={handleBackHome}
      />
    );
  }

  return <HomeScreen onSelectGame={handleSelectGame} />;
};

export default App;
