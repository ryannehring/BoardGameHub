import React from 'react';
import { roomBots } from '../../../hub/tableRoom';
import { Stepper, withoutGhosts } from '../../../hub/partyLobby';
import { TvLobby } from '../../../hub/tvRoom';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { ExpansionPicker } from '../CobExpansions';
import { ESTATE_MAPS, PLAYER_COLORS } from '../data';
import { COB_GUIDE } from '../guide';
import type { CobGameState } from '../types';
import { FIRST_ESTATE, GAME_ID, initials, readLobbyExpansions, readPhases } from '../viewHelpers';
import { LENGTHS } from './CobSetup';
import '../cobTv.css';

type Lan = ReturnType<typeof useLanRoom<CobGameState>>;

/** What the host decides for the whole room. */
export const RoomOptions: React.FC<{ lan: Lan }> = ({ lan }) => {
  const settings = lan.lobby?.settings;
  const length = LENGTHS.find((l) => l.id === readPhases(settings))!;
  return (
    <>
      <div>
        <span>How long?</span>
        <select aria-label="How long?" value={length.id} onChange={(e) => void lan.updateSettings({ totalPhases: Number(e.target.value) })}>
          {LENGTHS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
        </select>
        <small>{length.text}</small>
      </div>
      <ExpansionPicker value={readLobbyExpansions(settings)} onChange={(expansions) => void lan.updateSettings({ expansions })} />
    </>
  );
};

export const estateOf = (meta: Record<string, unknown> | undefined): string =>
  typeof meta?.estateId === 'string' && meta.estateId in ESTATE_MAPS ? meta.estateId : FIRST_ESTATE;

/** The TV before the match. Everybody picks a map on their phone. */
export const CobTvLobby: React.FC<{ lan: Lan; onStart: () => void; onLeave: () => void }> = ({ lan, onStart, onLeave }) => {
  if (!lan.roomId || !lan.lobby) return null;
  const lobby = withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const isHost = lobby.hostClientId === lan.clientId;
  const bots = Math.min(roomBots(lobby), Math.max(0, 4 - lobby.members.length));
  return (
    <TvLobby
      gameType={GAME_ID} gameName={COB_GUIDE.name} howTo={COB_GUIDE.cards} roomId={lan.roomId} lobby={lobby} isHost={isHost} seats={4}
      // The count on the TV leaves out the computer players.
      minPlayers={Math.max(1, 2 - bots)} bots={bots} error={lan.error} background={COB_CUTOUT_ASSETS.tabletopBg} accent="#e2b45c"
      describe={(m, index) => ({ color: PLAYER_COLORS[index], badge: initials(m.name), detail: `Map: ${ESTATE_MAPS[estateOf(m.meta)].name}` })}
      options={isHost && (
        <div className="pl-options cob-tv-options">
          <div>
            <span>Computer players</span>
            <Stepper value={bots} min={0} max={Math.max(0, 4 - lobby.members.length)} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} />
          </div>
          <RoomOptions lan={lan} />
        </div>
      )}
      onKick={(id) => void lan.kickMember(id)} onStart={onStart} onLeave={onLeave}
    />
  );
};
