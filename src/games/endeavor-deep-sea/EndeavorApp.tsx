import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { atTheDoor } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { choicesOf, EndeavorRoom, EndeavorSetup, firstChoices, localMatch, type SetupChoices } from './components/EndeavorSetup';
import { EndeavorHelp, type HelpTarget } from './EndeavorHelpCard';
import { EndeavorTable } from './EndeavorTable';
import { createGame } from './engine';
import type { EndeavorState } from './types';
import './endeavorDeepSea.css';

export const EndeavorDeepSeaApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<EndeavorState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [help, setHelp] = useState<HelpTarget | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<EndeavorState>({
    gameType: 'endeavor-deep-sea', initialRoomCode, maxPlayers: 4, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('endeavor-deep-sea', lan.roomId ? null : state, { over: state?.phase === 'game-over', goOn: setState, theme: 'maritime' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const rules = help && <EndeavorHelp target={help} state={null} onClose={() => setHelp(null)} onTarget={setHelp} />;
  if (door) {
    return (
      <>
        <EndeavorRoom lan={lan} initialCode={initialRoomCode} state={state} onRules={() => setHelp({ kind: 'rules' })} onWatch={() => setWatching(true)} />
        {rules}
      </>
    );
  }
  if (!state) {
    return (
      <>
        <EndeavorSetup
          choices={choices} onChoose={choose} lan={lan} unfinished={unfinished} onStart={() => setState(createGame(localMatch(choices)))}
          onRules={() => setHelp({ kind: 'rules' })} onMission={(id) => setHelp({ kind: 'mission', id })} onBackHome={onBackHome}
        />
        {rules}
      </>
    );
  }
  return (
    <EndeavorTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
