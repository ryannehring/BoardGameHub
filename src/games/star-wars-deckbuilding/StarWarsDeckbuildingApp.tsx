import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { distinctNames, isMadeUp } from '../../hub/words';
import { emblemUrl } from './Cards';
import { createStarWarsDeckGame, takeOver } from './engine';
import { factionPlural, nextWish, roomSettings, settingsFactions, sideColor, sidesOf } from './factions';
import { swdbGuide } from './guide';
import { SwdbHelp, type Help } from './SwdbHelp';
import { AI_NAMES, COVER, firstChoices, OptionRows, SidePicker, SwdbSetup, type SetupChoices } from './SwdbSetup';
import { SwdbTable } from './SwdbTable';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type { Faction, FactionId, StarWarsDeckState } from './types';
import './starWarsDeckbuilding.css';

const lookOfSide = (id: FactionId) => ({ image: emblemUrl(id), color: sideColor(id), detail: factionPlural(id) });

export const StarWarsDeckbuildingApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<StarWarsDeckState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  /** Two people pass this device to each other, and cover it in between. */
  const [handOver, setHandOver] = useState(true);
  const [watching, setWatching] = useState(false);
  const [help, setHelp] = useState<Help | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<StarWarsDeckState>({
    gameType: 'star-wars-deckbuilding', initialRoomCode, maxPlayers: 2, setLocalState: setState, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setState(phase === 'lobby' ? null : synced);
    },
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const local = useMemo(() => (state && !lan.roomId ? { state, handOver } : null), [state, lan.roomId, handOver]);
  const unfinished = useKeptMatch('star-wars-deckbuilding', local, {
    over: state !== null && state.winner !== null, theme: 'galactic',
    goOn: (kept) => { setHandOver(kept.handOver); setState(kept.state); },
  });

  /** Whoever opened the link and went away again is no player. */
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  // Restore seat names after SeatClaim + "Play again" when the lobby still holds a placeholder name.
  const lastSeatRef = useRef<{ roomId: string; name: string; restored: boolean } | null>(null);
  useEffect(() => {
    if (!state || !lan.roomId || !lan.controlledPlayerId) return;
    const player = state.players.find((p) => p.faction === lan.controlledPlayerId);
    if (player && !isMadeUp(player.name)) lastSeatRef.current = { roomId: lan.roomId, name: player.name, restored: false };
  }, [state, lan.roomId, lan.controlledPlayerId]);
  useEffect(() => {
    if (lan.phase !== 'lobby' || !lan.roomId || !lobby) return;
    const last = lastSeatRef.current;
    if (!last || last.roomId !== lan.roomId || last.restored) return;
    const me = lobby.members.find((m) => m.clientId === lan.clientId);
    if (!me) return;
    last.restored = true;
    if (isMadeUp(me.name)) {
      if (!savedPlayerName()) savePlayerName(last.name);
      void lan.updateMember({ name: last.name });
    }
  }, [lan.phase, lan.roomId, lobby, lan.clientId, lan.updateMember]);
  const settings = lobby ? roomSettings(lobby.settings) : choices.settings;
  const sides = settingsFactions(settings);
  const seats = lobby ? roomSeats(lobby, lan.here, lan.clientId, 2, AI_NAMES) : [];
  const { empire, rebel } = sidesOf(seats);
  const sideIn = (clientId: string): Faction | null => (empire?.clientId === clientId ? 'empire' : rebel?.clientId === clientId ? 'rebel' : null);
  const rules = <SwdbHelp help={help} settings={state?.settings ?? settings} onChange={setHelp} />;
  const openRules = () => setHelp({ page: 'turn' });

  const startRoom = () => {
    if (!empire || !rebel) return;
    const owners = { ...(empire.clientId && { empire: empire.clientId }), ...(rebel.clientId && { rebel: rebel.clientId }) };
    void lan.startGame(createStarWarsDeckGame({
      empireName: empire.name, rebelName: rebel.name, empireAI: empire.isAi, rebelAI: rebel.isAi, settings: { ...settings, ownScreens: true }, seed: resolveGameSeed(''),
    }), owners);
  };
  const startHere = () => {
    const { way, side, name, people } = choices;
    const me = name.trim() || 'You';
    const [first, second] = distinctNames(way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : side === 'empire' ? [me, AI_NAMES[0]!] : [AI_NAMES[0]!, me]);
    setHandOver(choices.handOver);
    setState(createStarWarsDeckGame({
      empireName: first, rebelName: second, empireAI: way === 'computer' && side === 'rebel', rebelAI: way === 'computer' && side === 'empire', settings: choices.settings, seed: resolveGameSeed(choices.seed),
    }));
  };
  const again = (last: StarWarsDeckState) => {
    const [first, second] = last.players;
    setState(createStarWarsDeckGame({ empireName: first.name, rebelName: second.name, empireAI: first.isAI, rebelAI: second.isAI, settings: last.settings, seed: resolveGameSeed('') }));
  };
  const leave = async () => {
    lastSeatRef.current = null;
    await lan.leaveRoom();
    setState(null);
  };

  if (atTheDoor(lan, Boolean(state), watching)) {
    const playing = state !== null && state.winner === null;
    const mine = sideIn(lan.clientId);
    const people = seats.filter((s) => s.clientId).length;
    const table = state && settingsFactions(state.settings);
    return (
      <>
        <TableRoom
          lan={lan} gameType="star-wars-deckbuilding" guide={swdbGuide(state?.settings ?? settings)} theme="galactic" cover={COVER} background={SWDB_CUTOUT_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers={!lobby || people < 2} lookOf={(member) => lookOfSide(sides[sideIn(member.clientId) ?? 'empire'])}
          pick={mine && (
            <SidePicker settings={settings} side={mine} taken={{ empire: empire?.name, rebel: rebel?.name }} onPick={(side) => void lan.updateMember({ meta: { side, sideAt: nextWish(lobby?.members ?? []) } })} />
          )}
          options={<OptionRows settings={settings} onChoose={(patch) => void lan.updateSettings({ ...patch })} />}
          seats={table ? state.players.filter((p) => !p.isAI || p.standIn || playing).map((p) => ({ id: p.faction, name: p.name, look: lookOfSide(table[p.faction]), computer: p.isAI && !p.standIn })) : undefined}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOver(now, id as Faction, name), () => true) : undefined}
          onStart={startRoom} onRules={openRules} onWatch={() => setWatching(true)}
        />
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <SwdbSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name, { ...choices.settings })} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={startHere} onRules={openRules} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <SwdbTable
      key={state.seed} state={state} lan={lan} handOver={handOver} onAgain={() => again(state)} onNewGame={() => void leave()}
      onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined} onBackHome={onBackHome}
    />
  );
};
