import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  choicesOf, COMPUTER_NAMES, EternalSetup, firstChoices, localMatch, modeOf, sameMatch, StageChoice, tableOf, tableOptions, tableText, type SetupChoices,
} from './components/EternalSetup';
import { EternalTable } from './components/EternalTable';
import { COLOR_HEX, ED_ASSETS, PLAYER_COLORS } from './data';
import { ED_CUTOUT_ASSETS } from './edCutoutAssets';
import { EternalHelpCard } from './EternalHelpCard';
import { apply, createGame } from './engine';
import { guideFor } from './guide';
import type { EternalState } from './types';
import { GAME_ID, THEME } from './viewHelpers';
import './eternal.css';
import './table.css';

/** Everybody has the same color in the waiting room as at the table. */
const look = (name: string, seat: number) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color: COLOR_HEX[PLAYER_COLORS[seat % 4]!] });

export function EternalDecksApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [state, setState] = useState<EternalState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<EternalState>({
    gameType: GAME_ID, initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch(GAME_ID, lan.roomId ? null : state, { over: Boolean(state?.outcome), goOn: setState, theme: THEME });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const settings = lan.lobby?.settings;
  const table = tableOf(settings?.table);
  const mode = modeOf(settings?.mode);
  const lastBots = useRef<{ seed: number; count: number } | null>(null);
  const syncedBotsFor = useRef<number | null>(null);
  if (!lan.roomId) {
    lastBots.current = null;
    syncedBotsFor.current = null;
  } else if (state) {
    lastBots.current = { seed: state.seed, count: state.players.filter((p) => p.ai && !p.standIn).length };
  }
  useEffect(() => {
    const prev = lastBots.current;
    if (!lan.roomId || lan.phase !== 'lobby' || !lan.lobby || lan.lobby.hostClientId !== lan.clientId || !prev) return;
    if (syncedBotsFor.current === prev.seed) return;
    syncedBotsFor.current = prev.seed;
    if (prev.count < roomBots(lan.lobby)) void lan.updateSettings({ bots: prev.count });
  }, [lan.roomId, lan.phase, lan.lobby, lan.clientId, lan.updateSettings]);
  const startRoom = () => {
    if (!lan.lobby) return;
    const people = roomSeats(lan.lobby, lan.here, lan.clientId, 4, COMPUTER_NAMES);
    const owners = Object.fromEntries(people.flatMap(({ clientId }, seat) => (clientId ? [[String(seat), clientId]] : [])));
    void lan.startGame(createGame({ players: people.map(({ name, isAi }) => ({ name, ai: isAi })), seed: resolveGameSeed(''), ...tableOptions(table, mode) }), owners);
  };

  const chosen = lan.lobby ? tableOptions(table, mode) : tableOptions(choices.table, choices.mode);
  const guide = guideFor(chosen.stage ?? 'A');
  const rules = rulesOpen && <EternalHelpCard start={{ kind: 'guide', tab: 'rules' }} game={null} chosen={chosen} onClose={() => setRulesOpen(false)} />;

  if (door) {
    const playing = Boolean(state && !state.outcome);
    const guestLobby = lan.phase === 'lobby' && lan.lobby && lan.lobby.hostClientId !== lan.clientId;
    const stageInfo = tableText(table, mode);
    const room = (
      <TableRoom
        lan={lan} gameType={GAME_ID} guide={guide} theme={THEME} cover={ED_ASSETS.cover} background={ED_CUTOUT_ASSETS.tabletopBg}
        initialCode={initialRoomCode} minPlayers={2} maxPlayers={4} computers
        options={<StageChoice table={table} mode={mode} onChange={(patch) => void lan.updateSettings(patch)} />}
        seats={state?.players.filter((p) => !p.ai || p.standIn || playing).map((p) => ({
          id: String(p.id), name: p.name, look: look(p.name, p.id), computer: p.ai && !p.standIn,
        }))}
        lookOf={(m, i) => look(m.name, i)}
        onTakeOver={playing ? (id, name) => lan.mutateShared((now) => apply(now, { type: 'take-over', seat: Number(id), name }), () => true) : undefined}
        onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
      />
    );
    return (
      <>
        {guestLobby ? (
          <div className="ed-guest-room tc-theme" data-theme={THEME}>
            <p className="ed-room-stage-bar" role="status"><b>You will play: {stageInfo.name}.</b> {stageInfo.text}</p>
            {room}
          </div>
        ) : room}
        {rules}
      </>
    );
  }

  if (!state) {
    return (
      <>
        <EternalSetup
          guide={guide} choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setState(createGame(localMatch(choices, resolveGameSeed(choices.seed))))}
          onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <EternalTable
      key={state.seed} state={state} lan={lan} onBackHome={onBackHome}
      onNewGame={() => { choose(choicesOf(state)); setState(null); }}
      onAgain={() => setState(createGame(sameMatch(state, resolveGameSeed(''))))}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
}
