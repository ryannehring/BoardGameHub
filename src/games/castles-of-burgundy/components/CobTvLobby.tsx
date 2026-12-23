import React from 'react';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { TvLobby } from '../../../hub/tvRoom';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { ExpansionPicker } from '../CobExpansions';
import { ESTATE_MAPS, PLAYER_COLORS } from '../data';
import type { CobGameState } from '../types';
import { GAME_ID, readLobbyExpansions } from '../viewHelpers';
import '../cobTv.css';

/** The TV before the game. Estates are picked on the phones. */
export const CobTvLobby: React.FC<{
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  onStart: () => void;
  onLeave: () => void;
}> = ({ lan, onStart, onLeave }) => {
  if (!lan.roomId || !lan.lobby) return null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const phases = lan.lobby.settings?.totalPhases === 3 ? 3 : 5;
  return (
    <TvLobby
      gameType={GAME_ID}
      roomId={lan.roomId}
      lobby={lan.lobby}
      isHost={isHost}
      seats={4}
      minPlayers={2}
      error={lan.error}
      background={COB_CUTOUT_ASSETS.tabletopBg}
      accent="#e2b45c"
      describe={(m, index) => ({
        color: PLAYER_COLORS[index],
        detail: ESTATE_MAPS[typeof m.meta?.estateId === 'string' ? m.meta.estateId : 'estate_1']?.name,
      })}
      options={
        <div className="cob-tv-options">
          <div className="cob-tv-length" role="group" aria-label="Game length">
            {([5, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                className={phases === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                aria-pressed={phases === n}
                disabled={!isHost}
                onClick={() => lan.updateSettings({ totalPhases: n })}
              >
                {n === 5 ? 'Full game, 5 phases' : 'Quick game, 3 phases'}
              </button>
            ))}
          </div>
          <ExpansionPicker
            value={readLobbyExpansions(lan.lobby.settings)}
            onChange={isHost ? (next) => lan.updateSettings({ expansions: next }) : undefined}
          />
        </div>
      }
      onKick={lan.kickMember}
      onStart={onStart}
      onLeave={onLeave}
    />
  );
};
