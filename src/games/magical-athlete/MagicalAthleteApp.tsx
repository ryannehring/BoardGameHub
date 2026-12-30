import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { savedPlayerName } from '../../hub/partyCoach';
import { Stepper, useOwnAnimal, withoutGhosts } from '../../hub/partyLobby';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { TvLobby, useTvView } from '../../hub/tvRoom';
import { TvTutorialOverlay } from '../../hub/TvTutorial';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { distinctNames } from '../../hub/words';
import { MA_ASSETS } from './assets';
import { DEFAULT_AI_NAMES, EDITION_META, MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from './data';
import { applyAction, createMagicalAthleteGame } from './engine';
import { MAGICAL_ATHLETE_GUIDE } from './guide';
import { CardsWindow, RulesWindow } from './MagicalAthleteHelpCard';
import { EDITIONS, firstChoices, MagicalAthleteSetup, type SetupChoices } from './MagicalAthleteSetup';
import { MagicalAthleteTable } from './MagicalAthleteTable';
import { COLOR_KEY, ColorPicker, COLORS, lookIn, seatsWithColors } from './seats';
import { drawnTwists, learnTwistsFromRooms, rememberTwists, rollFreshSeed } from './twistMemory';
import { MAGICAL_ATHLETE_TUTORIAL_LEGEND, MAGICAL_ATHLETE_TUTORIAL_SLIDES } from './tvTutorial';
import type { MagicalAthleteState, RacerId } from './types';
import './MagicalAthlete.css';

const NOBODY: readonly LobbyMember[] = [];

/** The racers that the host of a room has chosen. */
const roomEdition = (lobby: LobbyState | null) => Object.values(EDITION_META).find((e) => e.id === lobby?.settings?.edition) ?? EDITION_META.combined;

export const MagicalAthleteApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<MagicalAthleteState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [showTvTutorial, setShowTvTutorial] = useState(false);
  const [cards, setCards] = useState<RacerId[] | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const tv = useTvView('magical-athlete', useIsPhone());
  const lan = useLanRoom<MagicalAthleteState>({
    gameType: 'magical-athlete', initialRoomCode, maxPlayers: MAX_PLAYERS, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setState, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setState(phase === 'lobby' ? null : synced);
    },
  });
  const role = tv.roleIn(lan);
  const { lobby } = lan;
  const isHost = lobby?.hostClientId === lan.clientId;
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('magical-athlete', lan.roomId ? null : state, { over: state?.phase === 'game_over', goOn: setState, theme: 'arcade' });
  useOwnAnimal(lan.phase === 'lobby' ? lobby?.members ?? NOBODY : NOBODY, lan.clientId, COLORS, COLOR_KEY, lan.updateMember);
  // When returning to the waiting room after someone took over a computer seat, match the lobby bot count to what stayed.
  const lastBotsRef = useRef<{ roomId: string; count: number } | null>(null);
  useEffect(() => {
    if (!lan.roomId) {
      lastBotsRef.current = null;
      return;
    }
    if (state) {
      lastBotsRef.current = { roomId: lan.roomId, count: state.players.filter((p) => p.isAi && !p.standIn).length };
      return;
    }
    if (lan.phase === 'lobby' && isHost && lobby && lastBotsRef.current?.roomId === lan.roomId) {
      const { count } = lastBotsRef.current;
      lastBotsRef.current = null;
      if (roomBots(lobby) !== count) void lan.updateSettings({ bots: count });
    }
  }, [lan.roomId, lan.phase, state, isHost, lobby, lan.updateSettings]);

  // The next game starts with Twist cards that nobody here has seen lately.
  const twistsLeft = state?.twistDeck.length;
  useEffect(() => {
    if (state) rememberTwists(drawnTwists(state.twistDeck));
  }, [lan.roomId, state?.seed, twistsLeft]);
  const mayStart = lan.phase ? lan.phase === 'lobby' && isHost : !lan.looking;
  useEffect(() => {
    if (mayStart) void learnTwistsFromRooms();
  }, [lan.phase, mayStart]);

  const startRoom = () => {
    if (!lobby) return;
    const seats = seatsWithColors(roomSeats(lobby, lan.here, lan.clientId, MAX_PLAYERS, DEFAULT_AI_NAMES));
    if (seats.length < MIN_PLAYERS) return;
    const owners = Object.fromEntries(seats.flatMap(({ id, clientId }) => (clientId ? [[id, clientId]] : [])));
    void lan.startGame(createMagicalAthleteGame({ players: seats, edition: roomEdition(lobby).id, seed: rollFreshSeed() }), owners);
  };
  const startHere = (again = false) => {
    const names = distinctNames([choices.name.trim() || savedPlayerName() || 'You', ...DEFAULT_AI_NAMES.slice(0, choices.opponents)]);
    const seats = names.map((name, i) => ({ name, isAi: i > 0, colorId: PLAYER_COLORS[i].id }));
    if (choices.order === 'computer') seats.push(seats.shift()!);
    const fresh = { players: seats.map((seat, i) => ({ ...seat, id: `p_${i + 1}` })), edition: choices.edition, preserveOrder: choices.order !== 'random' };
    // The same table once more: a match that was kept on this device may have had other choices.
    const same = again && state ? { players: state.players.map(({ id, name, isAi, color }) => ({ id, name, isAi, colorId: PLAYER_COLORS.find((c) => c.hex === color)?.id })), edition: state.edition, preserveOrder: false } : fresh;
    setState(createMagicalAthleteGame({ ...same, seed: (!again && choices.seed.trim()) || rollFreshSeed() }));
  };
  const leave = async () => {
    await lan.leaveRoom();
    tv.clearView();
    setState(null);
  };

  const openRules = () => setRulesOpen(true);
  const rules = (
    <>
      {rulesOpen && <RulesWindow onClose={() => setRulesOpen(false)} onCards={setCards} />}
      {cards && <CardsWindow cards={cards} onClose={() => setCards(null)} />}
    </>
  );
  const edition = roomEdition(lobby);
  const editionPick = (
    <div>
      <span>Which racers?</span>
      {isHost || !role.isTv ? (
        <select aria-label="Which racers?" value={edition.id} onChange={(e) => void lan.updateSettings({ edition: e.target.value })}>
          {EDITIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      ) : <b>{edition.name}</b>}
      <small>{edition.description} Draft order is shuffled when the game starts.</small>
    </div>
  );

  if (role.isTv && lan.roomId && !state) {
    if (!lobby) return null;
    const room = withoutGhosts(lobby, lan.here, lan.clientId);
    const free = Math.max(0, MAX_PLAYERS - room.members.length);
    const bots = Math.min(roomBots(lobby), free);
    const look = lookIn(room.members);
    const missingTotal = MIN_PLAYERS - (room.members.length + bots);
    const tvBlocked = missingTotal > 0
      ? `Waiting for ${missingTotal} more ${missingTotal === 1 ? 'player' : 'players'}. You can also add computer players`
      : room.members.length === 0
        ? 'Waiting for a phone to join'
        : null;
    return (
      <>
        <TvLobby
          gameType="magical-athlete" gameName="Magical Athlete" roomId={lan.roomId} lobby={room} isHost={isHost} seats={MAX_PLAYERS} minPlayers={0} blockedBy={tvBlocked} bots={bots}
          error={lan.error} background={MA_ASSETS.playmat} accent="#fde047" howTo={MAGICAL_ATHLETE_GUIDE.cards} describe={look}
          tutorialOpen={showTvTutorial} onToggleTutorial={() => setShowTvTutorial((v) => !v)}
          options={(
            <div className="pl-options ma-tv-options">
              <div>
                <span>Computer players</span>
                {isHost ? <Stepper value={bots} min={0} max={free} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} /> : <b>{bots}</b>}
              </div>
              {editionPick}
            </div>
          )}
          onKick={lan.kickMember} onStart={startRoom} onLeave={() => void leave()}
        />
        <TvTutorialOverlay
          open={showTvTutorial}
          onClose={() => setShowTvTutorial(false)}
          gameName="Magical Athlete"
          accent="#fde047"
          slides={MAGICAL_ATHLETE_TUTORIAL_SLIDES}
          legend={MAGICAL_ATHLETE_TUTORIAL_LEGEND}
        />
        {rules}
      </>
    );
  }

  if (!role.isTv && atTheDoor(lan, Boolean(state), watching)) {
    const playing = state !== null && state.phase !== 'game_over';
    return (
      <div className="ma-room-wrap">
        <TableRoom
          lan={lan} gameType="magical-athlete" guide={MAGICAL_ATHLETE_GUIDE} theme="arcade" cover={MA_ASSETS.cover} background={MA_ASSETS.playmat}
          initialCode={initialRoomCode} minPlayers={MIN_PLAYERS} maxPlayers={MAX_PLAYERS} computers lookOf={lobby ? lookIn(lobby.members) : undefined}
          options={editionPick}
          pick={lobby && <ColorPicker members={lobby.members} clientId={lan.clientId} onPick={(id) => void lan.updateMember({ meta: { [COLOR_KEY]: id }, uniqueMetaKey: COLOR_KEY })} />}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: { emoji: p.emblem, color: p.color }, computer: p.isAi && !p.standIn }))}
          onTakeOver={playing ? (playerId, name) => void lan.mutateShared((now) => applyAction(now, { type: 'TAKE_OVER', playerId, name }), () => true) : undefined}
          onStart={startRoom} onRules={openRules} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <MagicalAthleteSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { tv.clearView(); return lan.createLobby(generateShortRoomCode(), choices.name); }}
          onTv={() => void tv.openTvRoom((code) => lan.createLobby(code, 'TV', {}, { hostAsDisplay: true }))}
          onJoin={(code) => { tv.clearView(); return lan.joinRoom(code, choices.name); }}
          onStart={() => startHere()} onRules={openRules} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <MagicalAthleteTable
      key={state.seed} state={state} lan={lan} role={role} onAgain={() => startHere(true)} onNewGame={() => void leave()} onBackHome={onBackHome}
      onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
