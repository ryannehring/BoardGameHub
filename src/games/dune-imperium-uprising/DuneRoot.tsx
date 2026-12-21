import React, { useCallback, useEffect, useState } from 'react';
import { fetchRoomState } from '../../hub/lanSync';
import type { GameAppProps } from '../../hub/types';
import { DuneApp } from './DuneApp';

const SixApp = React.lazy(() => import('./six/SixApp').then((m) => ({ default: m.SixApp })));
const StdApp = React.lazy(() => import('./std/StdApp').then((m) => ({ default: m.StdApp })));

/**
 * Chooses the table: the printed 1–4 player game (`std`), the six-player team game, or the earlier
 * 1–4 player version, which rooms created before the printed game (no `mode` setting) still use.
 */
type Table = 'std' | 'six' | 'legacy';
const tableFor = (mode: unknown): Table => (mode === 'six' ? 'six' : mode === 'std' ? 'std' : 'legacy');
const loading = <p role="status" style={{ padding: 24 }}>Loading…</p>;

export const DuneRoot: React.FC<GameAppProps> = (props) => {
  const { initialRoomCode, onBackHome } = props;
  const [view, setView] = useState<{ table: Table; room: string | null } | null>(
    initialRoomCode ? null : { table: 'std', room: null }
  );
  const [roomError, setRoomError] = useState<{ room: string; message: string } | null>(null);

  // A room code can lead to any of the tables, so look at the room first.
  const openRoom = useCallback((room: string) => {
    setView(null);
    setRoomError(null);
    fetchRoomState(room).then(
      (r) => {
        if (!r) {
          setRoomError({ room, message: `Room ${room} could not be found.` });
          return;
        }
        setView({ table: tableFor(r.lobby?.settings?.mode), room });
      },
      () => {
        setRoomError({ room, message: `Could not reach room ${room}. Check your connection and try again.` });
      }
    );
  }, []);
  useEffect(() => { if (initialRoomCode) openRoom(initialRoomCode); }, [initialRoomCode, openRoom]);

  if (roomError) {
    return (
      <div role="alert" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420 }}>
        <p style={{ margin: 0 }}>{roomError.message}</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={() => openRoom(roomError.room)}>Retry</button>
          <button type="button" onClick={() => { setRoomError(null); setView({ table: 'std', room: null }); }}>Open New Table</button>
          {onBackHome && <button type="button" onClick={onBackHome}>Back Home</button>}
        </div>
      </div>
    );
  }
  if (!view) return <p role="status" style={{ padding: 24 }}>Opening the room…</p>;
  if (view.table === 'six') {
    return (
      <React.Suspense fallback={loading}>
        <SixApp initialRoomCode={view.room} onBackHome={onBackHome} onStandardGame={(room = null) => (room ? openRoom(room) : setView({ table: 'std', room: null }))} />
      </React.Suspense>
    );
  }
  if (view.table === 'std') {
    return (
      <React.Suspense fallback={loading}>
        <StdApp
          initialRoomCode={view.room} onBackHome={onBackHome} onOtherRoom={openRoom}
          onSixGame={(room = null) => (room ? openRoom(room) : setView({ table: 'six', room: null }))}
          onLegacy={() => setView({ table: 'legacy', room: null })}
        />
      </React.Suspense>
    );
  }
  return <DuneApp {...props} initialRoomCode={view.room} onOpenTeams={(room = null) => (room ? openRoom(room) : setView({ table: 'six', room: null }))} />;
};
