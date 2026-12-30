import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { Stepper, withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { Moment } from '../../hub/tableCoach';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { TvLobby, useTvView } from '../../hub/tvRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone } from '../../hub/useViewport';
import { distinctNames } from '../../hub/words';
import { hothGuide } from './guide';
import { HOTH_COVER_IMG, HOTH_EMBLEM_IMG, HOTH_TABLE_IMG } from './hothAssets';
import { SIDE_COLOR } from './HothBoard';
import { createHothGame, rematch, SCENARIO_BY_ID, takeOverSeat, type HothState, type Side } from './hothEngine';
import { HothHelp, type HelpTopic } from './HothHelp';
import { AI_NAMES, firstChoices, HothSetup, MissionCard, missionIn, MissionPicker, SidePicker, type SetupChoices } from './HothSetup';
import { HothTable } from './HothTable';
import { nextWish, sideName, sidesOf } from './story';
import './hoth.css';

const lookOfSide = (side: Side) => ({ image: HOTH_EMBLEM_IMG[side], color: SIDE_COLOR[side], detail: sideName(side) });

const LobbySideNotice: React.FC<{ side: Side; first: Side }> = ({ side, first }) => {
  const [seen, setSeen] = useState<{ side: Side; swaps: number }>({ side, swaps: 0 });
  useEffect(() => {
    setSeen((prev) => (prev.side === side ? prev : { side, swaps: prev.swaps + 1 }));
  }, [side]);
  return (
    <>
      <p className={`hoth-lobby-side is-${side}`} role="status">
        <img src={HOTH_EMBLEM_IMG[side]} alt="" />
        <span>You play the <b>{sideName(side)}</b> · {first === side ? 'Goes first' : 'Goes second'}</span>
      </p>
      {seen.swaps > 0 && (
        <Moment
          id={`side-${side}-${seen.swaps}`} theme="ice"
          title={`You play the ${sideName(side)}`}
          text={first === side ? 'You go first.' : 'You go second.'}
        />
      )}
    </>
  );
};

export const HothApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<HothState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  /** Two people pass this device to each other, and cover it in between. */
  const [handOver, setHandOver] = useState(true);
  const [watching, setWatching] = useState(false);
  const [help, setHelp] = useState<HelpTopic | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const tv = useTvView('battle-of-hoth', useIsPhone());
  const lan = useLanRoom<HothState>({
    gameType: 'battle-of-hoth', initialRoomCode, maxPlayers: 2, spectatorAutoJoin: tv.openedAsScreen, setLocalState: setState, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setState(phase === 'lobby' ? null : synced);
    },
  });
  const role = tv.roleIn(lan);
  useSeedForOneGame(state, lan.roomId, setSeed);
  const local = useMemo(() => (state && !lan.roomId ? { state, handOver } : null), [state, lan.roomId, handOver]);
  const unfinished = useKeptMatch('battle-of-hoth', local, {
    over: state !== null && state.winner !== null, theme: 'ice',
    goOn: (kept) => { setHandOver(kept.handOver); setState(kept.state); },
  });

  /** Whoever opened the link and went away again is no player. */
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const mission = missionIn(lobby?.settings);
  const { first } = SCENARIO_BY_ID[mission.scenarioId];
  const seats = lobby ? roomSeats(lobby, lan.here, lan.clientId, 2, AI_NAMES) : [];
  const [rebel, empire] = sidesOf(seats);
  const sideIn = (clientId: string): Side | null => (rebel?.clientId === clientId ? 'rebel' : empire?.clientId === clientId ? 'empire' : null);
  const openRules = () => setHelp({ tab: 'rules' });
  const rules = <HothHelp topic={help} onChange={setHelp} />;

  const startRoom = () => {
    if (!rebel || !empire) return;
    const owners = { ...(rebel.clientId && { p_1: rebel.clientId }), ...(empire.clientId && { p_2: empire.clientId }) };
    void lan.startGame(createHothGame({
      ...mission, rebelName: rebel.name, empireName: empire.name, aiSide: rebel.isAi ? 'rebel' : empire.isAi ? 'empire' : 'none', seed: resolveGameSeed(''),
    }), owners);
  };
  const startHere = () => {
    const { way, side, name, people } = choices;
    const me = name.trim() || 'You';
    const [first, second] = distinctNames(
      way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : side === 'rebel' ? [me, AI_NAMES[0]!] : [AI_NAMES[0]!, me]
    );
    setHandOver(choices.handOver);
    setState(createHothGame({
      ...choices.mission, rebelName: first!, empireName: second!, aiSide: way === 'device' ? 'none' : side === 'rebel' ? 'empire' : 'rebel', seed: resolveGameSeed(choices.seed),
    }));
  };
  const leave = async () => {
    await lan.leaveRoom();
    tv.clearView();
    setState(null);
  };
  const openRoom = (code: string, name: string, extra?: { hostAsDisplay: boolean }) => lan.createLobby(code, name, { ...choices.mission }, extra);

  if (role.isTv && lan.roomId && !state) {
    if (!lobby) return null;
    const isHost = lobby.hostClientId === lan.clientId;
    const free = Math.max(0, 2 - lobby.members.length);
    const bots = Math.min(roomBots(lobby), free, 1);
    return (
      <>
        <TvLobby
          gameType="battle-of-hoth" gameName="Battle of Hoth" roomId={lan.roomId} lobby={lobby} isHost={isHost} seats={2} minPlayers={2 - bots} bots={bots} error={lan.error}
          // The mission has a place of its own on this page.
          background={HOTH_TABLE_IMG} accent="#7dd3fc" howTo={hothGuide(mission.scenarioId).cards.filter((_, i) => i !== 1)}
          describe={(member) => lookOfSide(sideIn(member.clientId) ?? 'rebel')}
          options={(
            <div className="hoth-tv-options">
              <div className="pl-options">
                <div>
                  <span>Computer player</span>
                  {isHost ? <Stepper value={bots} min={0} max={Math.min(1, free)} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} /> : <b>{bots}</b>}
                </div>
              </div>
              <MissionPicker choice={mission} readOnly={!isHost} onChoose={(patch) => void lan.updateSettings({ ...patch })} />
            </div>
          )}
          onKick={lan.kickMember} onStart={startRoom} onLeave={() => void leave()}
        />
        {rules}
      </>
    );
  }

  if (!role.isTv && atTheDoor(lan, Boolean(state), watching)) {
    const playing = state !== null && state.winner === null;
    const mine = sideIn(lan.clientId);
    const people = seats.filter((s) => s.clientId).length;
    return (
      <div className="hoth-room-wrap">
        <TableRoom
          lan={lan} gameType="battle-of-hoth" guide={hothGuide(state?.setup.scenarioId ?? mission.scenarioId)} theme="ice" cover={HOTH_COVER_IMG} background={HOTH_TABLE_IMG}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers={!lobby || people < 2} lookOf={(member) => lookOfSide(sideIn(member.clientId) ?? 'rebel')}
          pick={mine && (
            <>
              <SidePicker
                side={mine} first={first} taken={{ rebel: rebel?.name, empire: empire?.name }}
                onPick={(side) => void lan.updateMember({ meta: { side, sideAt: nextWish(lobby?.members ?? []) } })}
              />
              {lobby?.hostClientId !== lan.clientId && <MissionCard choice={mission} />}
            </>
          )}
          options={<MissionPicker choice={mission} onChoose={(patch) => void lan.updateSettings({ ...patch })} />}
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({ id: p.id, name: p.name, look: lookOfSide(p.side), computer: p.isAi && !p.standIn }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => {
            const taken = takeOverSeat(now, id, name);
            return taken.ok ? taken.state : now;
          }, () => true) : undefined}
          onStart={startRoom} onRules={openRules} onWatch={() => setWatching(true)}
        />
        {lan.phase === 'lobby' && mine && <LobbySideNotice side={mine} first={first} />}
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <HothSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => { tv.clearView(); return openRoom(generateShortRoomCode(), choices.name); }}
          onTv={() => void tv.openTvRoom((code) => openRoom(code, 'Battle of Hoth', { hostAsDisplay: true }))}
          onJoin={(code) => { tv.clearView(); return lan.joinRoom(code, choices.name); }}
          onStart={startHere} onRules={openRules} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <HothTable
      key={state.seed} state={state} lan={lan} role={role} handOver={handOver}
      onAgain={() => setState(rematch(state))} onNewGame={() => void leave()} onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined} onBackHome={onBackHome}
    />
  );
};
