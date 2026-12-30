import React, { useCallback, useEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import { resolveGameSeed } from '../../hub/random';
import { atTheDoor, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { AI_NAMES, firstChoices, localSeats, PrSetup, type SetupChoices } from './components/PrSetup';
import { PUERTO_RICO_GUIDE } from './guide';
import { PR_CUTOUT_ASSETS } from './prCutoutAssets';
import { createPuertoRicoGame, setStandIn, takeOver } from './puertoRicoEngine';
import { PuertoRicoRules } from './PuertoRicoHelpCard';
import { PuertoRicoTable } from './PuertoRicoTable';
import type { PuertoRicoState } from './types';
import './puertoRico.css';

const MOST_PLAYERS = 5;

/** The first seat is governor in the first round, so that is not always the same person. Everybody keeps their neighbors. */
const seatedBy = <T,>(people: readonly T[], seed: number): T[] => people.map((_, i) => people[(i + (seed % people.length)) % people.length]);

export const PuertoRicoApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<PuertoRicoState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<PuertoRicoState>({
    gameType: 'puerto-rico', initialRoomCode, maxPlayers: MOST_PLAYERS, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('puerto-rico', lan.roomId ? null : state, { over: state?.phase === 'game_over', goOn: setState, theme: 'maritime' });

  const startRoom = () => {
    if (!lan.lobby) return;
    const seed = resolveGameSeed('');
    const seats = seatedBy(roomSeats(lan.lobby, lan.here, lan.clientId, MOST_PLAYERS, AI_NAMES), seed);
    const game = createPuertoRicoGame({ players: seats.map(({ name, isAi }) => ({ name, isAi })), seed });
    void lan.startGame(game, Object.fromEntries(seats.flatMap(({ clientId }, i) => (clientId ? [[game.players[i].id, clientId]] : []))));
  };
  const startHere = () => {
    const seed = resolveGameSeed(choices.seed);
    setState(createPuertoRicoGame({ players: seatedBy(localSeats(choices), seed), seed }));
  };

  const rules = rulesOpen && <PuertoRicoRules onClose={() => setRulesOpen(false)} />;

  const doorOpen = atTheDoor(lan, Boolean(state), watching);
  useEffect(() => {
    if (!doorOpen || lan.phase === 'lobby') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const back = document.querySelector<HTMLButtonElement>('.pr-door .pl-claim[role="alertdialog"] .pl-btn:not(.is-go), .pr-door form.pl-claim .pl-btn:not(.is-go)');
      if (!back) return;
      e.preventDefault();
      back.click();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [doorOpen, lan.phase]);

  if (doorOpen) {
    const playing = Boolean(state) && state?.phase !== 'game_over';
    return (
      <div className="pr-door">
        <TableRoom
          lan={lan} gameType="puerto-rico" guide={PUERTO_RICO_GUIDE} theme="maritime" cover="/assets/hub/cover-puerto-rico.webp" background={PR_CUTOUT_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={2} maxPlayers={MOST_PLAYERS} computers
          seats={state?.players.filter((p) => !p.isAi || p.standIn || playing).map((p) => ({
            id: p.id, name: p.name, look: { badge: p.name.slice(0, 2).toUpperCase(), color: p.color }, computer: p.isAi && !p.standIn,
          }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => takeOver(now, id, name), () => true) : undefined}
          onStart={startRoom} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rules}
      </div>
    );
  }

  if (!state) {
    return (
      <>
        <PrSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name)} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={startHere} onRules={() => setRulesOpen(true)} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }

  return (
    <PuertoRicoTable
      key={state.seed} state={state} lan={lan} onNewGame={() => setState(null)} onBackHome={onBackHome}
      onStandIn={(id, on) => lan.mutateShared((now) => setStandIn(now, id, on), () => true, true)}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
