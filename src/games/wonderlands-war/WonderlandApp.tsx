import React, { useCallback, useLayoutEffect, useState } from 'react';
import { useKeptMatch } from '../../hub/keptMatch';
import { atTheDoor } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { choicesOf, firstChoices, WonderlandRoom, WonderlandSetup, type SetupChoices } from './components/WonderlandSetup';
import { apply } from './engine';
import type { WonderState } from './types';
import { WonderlandHelpCard, type HelpTarget } from './WonderlandHelpCard';
import { WonderlandTable } from './WonderlandTable';
import { SheetsModal } from './WonderlandVisuals';
import './wonderland.css';

export const WonderlandApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [state, setState] = useState<WonderState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [help, setHelp] = useState<HelpTarget | 'sheets' | null>(null);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<WonderState>({
    gameType: 'wonderlands-war', initialRoomCode, maxPlayers: 5, setLocalState: setState, onStateSync: (synced) => setState(synced), coverForHost: true,
  });
  useSeedForOneGame(state, lan.roomId, setSeed);
  const unfinished = useKeptMatch('wonderlands-war', lan.roomId ? null : state, { over: state?.phase === 'game-over', goOn: setState, theme: 'wonderland' });

  const door = atTheDoor(lan, Boolean(state), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(state)]);

  const onRules = () => setHelp({ kind: 'rules' });
  const rules = help === 'sheets' ? <SheetsModal onClose={() => setHelp(null)} />
    : help && help.kind !== 'player' && <WonderlandHelpCard target={help} game={null} you={null} onTarget={setHelp} onSheets={() => setHelp('sheets')} onClose={() => setHelp(null)} />;

  if (door) {
    return (
      <>
        <WonderlandRoom
          lan={lan} initialCode={initialRoomCode} state={state} onRules={onRules} onWatch={() => setWatching(true)}
          onTakeOver={(id, name) => lan.mutateShared((now) => apply(now, { type: 'take-over', seat: Number(id), name }), () => true)}
        />
        {rules}
      </>
    );
  }
  if (!state) {
    return (
      <>
        <WonderlandSetup lan={lan} choices={choices} onChoose={choose} unfinished={unfinished} onStart={setState} onRules={onRules} onBackHome={onBackHome} />
        {rules}
      </>
    );
  }
  return (
    <WonderlandTable
      key={state.seed} state={state} lan={lan} onNewGame={() => { choose(choicesOf(state)); setState(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
