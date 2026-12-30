import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { distinctNames } from '../../hub/words';
import { wotrGuide, WotrRules, type RuleTopic } from './guide';
import { AI_NAME, nextWish, SIDE_NAME, sidesOf } from './story';
import type { Side, WotrState } from './types';
import { createWotrGame, takeOver } from './wotrEngine';
import { PICTURE } from './WotrPieces';
import { firstChoices, SidePicker, WotrSetup, type SetupChoices } from './WotrSetup';
import { WotrTable } from './WotrTable';
import './wotr.css';

const lookOfSide = (side: Side) => ({ image: PICTURE.crest[side], color: side === 'fp' ? '#7db4e8' : '#ea8a7e', detail: SIDE_NAME[side] });

export const WarOfTheRingApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<WotrState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  /** Two people pass this device to each other, and cover it in between. */
  const [handOver, setHandOver] = useState(true);
  const [watching, setWatching] = useState(false);
  const [topic, setTopic] = useState<RuleTopic | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<WotrState>({
    gameType: 'war-of-the-ring', initialRoomCode, maxPlayers: 2, setLocalState: setState, coverForHost: true,
    onStateSync: (synced, { phase }) => {
      if (phase === 'lobby') setWatching(false);
      setState(phase === 'lobby' ? null : synced);
    },
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const local = useMemo(() => (state && !lan.roomId ? { state, handOver } : null), [state, lan.roomId, handOver]);
  const unfinished = useKeptMatch('war-of-the-ring', local, {
    over: state !== null && state.winner !== null, theme: 'temple',
    goOn: (kept) => { setHandOver(kept.handOver); setState(kept.state); },
  });
  const openRules = () => setTopic('win');
  const rules = <WotrRules topic={topic} onClose={() => setTopic(null)} />;

  /** Whoever opened the link and went away again is no player. */
  const lobby = lan.lobby && withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const seats = lobby ? roomSeats(lobby, lan.here, lan.clientId, 2, [AI_NAME]) : [];
  const [fp, shadow] = sidesOf(seats);
  const sideIn = (clientId: string): Side | null => (fp?.clientId === clientId ? 'fp' : shadow?.clientId === clientId ? 'shadow' : null);

  const startRoom = () => {
    if (!fp || !shadow) return;
    void lan.startGame(
      createWotrGame({ fpName: fp.name, shadowName: shadow.name, fpAi: fp.isAi, shadowAi: shadow.isAi, seed: resolveGameSeed('') }),
      { ...(fp.clientId && { fp: fp.clientId }), ...(shadow.clientId && { shadow: shadow.clientId }) },
    );
  };
  const startHere = () => {
    const { way, side, name, people } = choices;
    const me = name.trim() || 'You';
    const [fpName, shadowName] = distinctNames(way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : side === 'fp' ? [me, AI_NAME] : [AI_NAME, me]);
    setHandOver(choices.handOver);
    setState(createWotrGame({ fpName: fpName!, shadowName: shadowName!, fpAi: way !== 'device' && side === 'shadow', shadowAi: way !== 'device' && side === 'fp', seed: resolveGameSeed(choices.seed) }));
  };
  const again = (swap: boolean) => {
    if (!state) return;
    const [a, b] = swap ? [state.players.shadow, state.players.fp] : [state.players.fp, state.players.shadow];
    setState(createWotrGame({ fpName: a.name, shadowName: b.name, fpAi: a.isAi, shadowAi: b.isAi, seed: resolveGameSeed('') }));
  };
  const leave = async () => {
    await lan.leaveRoom();
    setState(null);
  };

  const mySeatName = useRef<string | null>(null);
  const restoredName = useRef<string | null>(null);
  useEffect(() => {
    if (lan.phase === 'playing' && state && (lan.controlledPlayerId === 'fp' || lan.controlledPlayerId === 'shadow')) {
      const name = state.players[lan.controlledPlayerId].name.trim();
      if (name && !/^Player \d+$/.test(name)) mySeatName.current = name;
    }
  }, [lan.phase, lan.controlledPlayerId, state]);
  useEffect(() => {
    if (!lan.roomId || lan.phase !== 'lobby' || !lan.lobby) {
      restoredName.current = null;
      return;
    }
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    const saved = mySeatName.current;
    if (me && saved && /^Player \d+$/.test(me.name.trim()) && restoredName.current !== lan.roomId) {
      restoredName.current = lan.roomId;
      void lan.updateMember({ name: saved });
    }
  }, [lan.roomId, lan.phase, lan.lobby, lan.clientId, lan.updateMember]);

  if (atTheDoor(lan, Boolean(state), watching)) {
    const playing = state !== null && state.winner === null;
    const mine = sideIn(lan.clientId);
    return (
      <div className="wr-room-wrap">
        <TableRoom
          lan={lan} gameType="war-of-the-ring" guide={wotrGuide} theme="temple" cover={PICTURE.cover} background={PICTURE.table}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={2} computers={!lobby || seats.filter((s) => s.clientId).length < 2} lookOf={(member) => lookOfSide(sideIn(member.clientId) ?? 'fp')}
          pick={mine && (
            <SidePicker side={mine} taken={{ fp: fp?.name, shadow: shadow?.name }} onPick={(side) => void lan.updateMember({ meta: { side, sideAt: nextWish(lobby?.members ?? []) } })} />
          )}
          seats={state ? (['fp', 'shadow'] as const).map((id) => ({ id, ...state.players[id] })).filter((p) => !p.isAi || p.standIn || playing)
            .map(({ id, name, isAi, standIn }) => ({ id, name, look: lookOfSide(id), computer: isAi && !standIn })) : undefined}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOver(now, id as Side, name), () => true) : undefined}
          onStart={startRoom} onRules={openRules} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <WotrSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name, {})} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={startHere} onRules={openRules} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <WotrTable
      key={state.seed} state={state} lan={lan} handOver={handOver} onAgain={again} onNewGame={() => void leave()}
      onTakeSeat={watching && !lan.controlledPlayerId ? () => setWatching(false) : undefined} onBackHome={onBackHome}
    />
  );
};
