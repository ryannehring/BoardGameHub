import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { animalsOf, statusOf, Stepper, useOwnAnimal, withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { TvLobby, useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { distinctNames } from '../../hub/words';
import './arnak.css';
import { ARNAK_DELUXE_ASSETS } from './arnakCutoutAssets';
import { PLAYER_COLOR_HEX } from './assets';
import { RulesModal } from './components/ArnakModals';
import { AI_NAMES, ArnakSetup, BoardSidePicker, CAMPS, CampPicker, choicesOf, firstChoices, type SetupChoices } from './components/ArnakSetup';
import { ArnakTable } from './components/ArnakTable';
import { applyArnakAction, createArnakGame } from './engine/arnakEngine';
import { ARNAK_GUIDE, ARNAK_TV_CARDS } from './guide';
import type { ArnakState, BoardSide, PlayerColor } from './types';

const GAME_ID = 'lost-ruins-of-arnak';
const NOBODY: LobbyMember[] = [];

const lookOf = (color: PlayerColor) => ({ image: ARNAK_DELUXE_ASSETS.archaeologists[color], color: PLAYER_COLOR_HEX[color] });

/** The colors nobody has taken, for the computer players. */
const freeColors = (taken: readonly PlayerColor[]) => CAMPS.map((c) => c.id).filter((c) => !taken.includes(c));

/** A match on this device only. */
function localGame({ way, name, color, opponents, redTiles, count, people, side, seed }: SetupChoices): ArnakState {
  const others = freeColors([color]);
  const seats = way === 'device'
    ? people.slice(0, count).map((p, i) => ({ name: p.name.trim() || `Player ${i + 1}`, color: p.color, isAi: false }))
    : [
        { name: name.trim() || 'Explorer', color, isAi: false },
        ...(way === 'computer' ? AI_NAMES.slice(0, opponents) : []).map((ai, i) => ({ name: ai, color: others[i], isAi: true })),
      ];
  const names = distinctNames(seats.map((s) => s.name));
  return createArnakGame({
    players: seats.map((s, i) => ({ ...s, name: names[i] })),
    soloDifficulty: redTiles,
    side,
    seed: resolveGameSeed(seed),
  });
}

export const LostRuinsOfArnakApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<ArnakState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const tv = useTvView(GAME_ID, useIsPhone());
  const lan = useLanRoom<ArnakState>({
    gameType: GAME_ID, initialRoomCode, maxPlayers: 4, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  const role = tv.roleIn(lan);
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('lost-ruins-of-arnak', lan.roomId ? null : state, { over: Boolean(state?.gameOver), goOn: setState, theme: 'temple' });

  // ---- The waiting room ----
  const lobby = lan.phase === 'lobby' && lan.lobby ? withoutGhosts(lan.lobby, lan.here, lan.clientId) : null;
  const members = lobby?.members ?? NOBODY;
  useOwnAnimal(members, lan.clientId, CAMPS, 'color', lan.updateMember);
  const colors = animalsOf(members, CAMPS, 'color').map((c) => c.id);
  const side: BoardSide = lan.lobby?.settings?.boardSide === 'snake' ? 'snake' : 'bird';
  const isHost = lan.lobby?.hostClientId === lan.clientId;
  const sidePicker = <BoardSidePicker value={side} onPick={isHost ? (boardSide) => void lan.updateSettings({ boardSide }) : undefined} />;

  // A latecomer who took over a computer player cannot change lobby settings mid-match, so sync bots when returning.
  const wasPlayingRef = useRef(false);
  const lastBotsRef = useRef<number | null>(null);
  useEffect(() => {
    if (!lan.roomId) {
      wasPlayingRef.current = false;
      lastBotsRef.current = null;
    } else if (lan.phase === 'playing' && state) {
      wasPlayingRef.current = true;
      lastBotsRef.current = state.players.filter((p) => p.isAi && !p.standIn).length;
    } else if (lan.phase === 'lobby' && lan.lobby && wasPlayingRef.current) {
      wasPlayingRef.current = false;
      const botsNow = lastBotsRef.current;
      if (isHost && botsNow !== null && roomBots(lan.lobby) !== botsNow) {
        void lan.updateSettings({ bots: botsNow });
      }
    }
  }, [lan.roomId, lan.phase, lan.lobby, lan.updateSettings, isHost, state]);

  const startRoom = () => {
    if (!lan.lobby) return;
    const seats = roomSeats(lan.lobby, lan.here, lan.clientId, 4, AI_NAMES);
    const taken = seats.flatMap((s) => { const i = members.findIndex((m) => m.clientId === s.clientId); return i < 0 ? [] : [colors[i]]; });
    const all = [...taken, ...freeColors(taken)];
    const game = createArnakGame({ players: seats.map(({ name, isAi }, i) => ({ name, isAi, color: all[i] })), side, seed: resolveGameSeed('') });
    void lan.startGame(game, Object.fromEntries(seats.flatMap(({ clientId }, i) => (clientId ? [[game.players[i].id, clientId]] : []))));
  };

  const leave = async () => {
    if (lan.roomId) await lan.leaveRoom();
    else if (state) choose(choicesOf(state));
    tv.clearView();
    setWatching(false);
    setState(null);
  };
  const join = (code: string) => {
    tv.clearView();
    return lan.joinRoom(code, choices.name);
  };

  const rules = rulesOpen && <RulesModal side={state?.boardSide ?? side} onClose={() => setRulesOpen(false)} />;

  if (role.isTv && lobby && lan.roomId) {
    const bots = Math.min(roomBots(lobby), 4 - members.length);
    return (
      <TvLobby
        gameType={GAME_ID} gameName={ARNAK_GUIDE.name} howTo={ARNAK_TV_CARDS} roomId={lan.roomId} lobby={lobby} isHost={isHost} error={lan.error}
        seats={4} bots={bots} minPlayers={Math.max(1, 2 - bots)} background={ARNAK_DELUXE_ASSETS.tabletopBg} accent="#e7c273"
        describe={(m, i) => ({ ...lookOf(colors[i]), detail: statusOf(m, lan.here) })}
        options={(
          <div className="arnak-tv-options">
            {sidePicker}
            {isHost && (
              <div className="arnak-choice">
                <h3>Computer players</h3>
                <Stepper value={bots} min={0} max={Math.max(0, 4 - members.length)} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} />
              </div>
            )}
          </div>
        )}
        onKick={(id) => void lan.kickMember(id)} onStart={startRoom} onLeave={() => void leave()}
      />
    );
  }

  if (!role.isTv && atTheDoor(lan, Boolean(state), watching)) {
    const playing = state && !state.gameOver;
    return (
      <div className="arnak-door">
        <TableRoom
          lan={lan} gameType={GAME_ID} guide={ARNAK_GUIDE} theme="temple" cover={ARNAK_DELUXE_ASSETS.hubCover} background={ARNAK_DELUXE_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers options={sidePicker}
          pick={<CampPicker members={members} clientId={lan.clientId} onPick={(color) => void lan.updateMember({ meta: { color }, uniqueMetaKey: 'color' })} />}
          lookOf={(m) => lookOf(colors[members.findIndex((o) => o.clientId === m.clientId)] ?? 'red')}
          seats={state?.players.map((p) => ({ id: p.id, name: p.name, look: lookOf(p.color), computer: p.isAi && !p.standIn }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared(
            (now) => applyArnakAction(now, 0, { t: 'takeOver', player: now.players.findIndex((p) => p.id === id), name }).state, () => true
          ) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  // The room is there, and its match arrives in a moment.
  if (!state && lan.roomId) return <div className="arnak-shell" />;

  if (!state) {
    return (
      <>
        <ArnakSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { tv.clearView(); return lan.createLobby(generateShortRoomCode(), choices.name, { boardSide: choices.side }); }} onJoin={join}
          onTv={() => void tv.openTvRoom((code) => lan.createLobby(code, 'Arnak table', { boardSide: choices.side }, { hostAsDisplay: true }))}
          onStart={() => { tv.clearView(); setState(localGame(choices)); }} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return <ArnakTable key={state.seed} state={state} lan={lan} role={role} onExit={() => void leave()} onBackHome={onBackHome} />;
};
