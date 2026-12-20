import React, { useEffect, useState } from 'react';
import { fetchRoomState } from '../../hub/lanSync';
import type { GameAppProps } from '../../hub/types';
import { DuneApp } from './DuneApp';

const SixApp = React.lazy(() => import('./six/SixApp').then((m) => ({ default: m.SixApp })));

/** Chooses between the 1–4 player game and the six-player team game. */
export const DuneRoot: React.FC<GameAppProps> = (props) => {
  const { initialRoomCode, onBackHome } = props;
  const [view, setView] = useState<{ six: boolean; room: string | null } | null>(
    initialRoomCode ? null : { six: false, room: null }
  );

  // An invite link can lead to either game, so look at the room first.
  useEffect(() => {
    if (!initialRoomCode) return;
    let alive = true;
    const open = (six: boolean) => alive && setView({ six, room: initialRoomCode });
    fetchRoomState(initialRoomCode).then((r) => open(r?.lobby?.settings?.mode === 'six'), () => open(false));
    return () => { alive = false; };
  }, [initialRoomCode]);

  if (!view) return <p role="status" style={{ padding: 24 }}>Opening the room…</p>;
  if (view.six) {
    return (
      <React.Suspense fallback={<p role="status" style={{ padding: 24 }}>Loading…</p>}>
        <SixApp initialRoomCode={view.room} onBackHome={onBackHome} onStandardGame={(room = null) => setView({ six: false, room })} />
      </React.Suspense>
    );
  }
  return <DuneApp {...props} initialRoomCode={view.room} onOpenTeams={(room = null) => setView({ six: true, room })} />;
};
