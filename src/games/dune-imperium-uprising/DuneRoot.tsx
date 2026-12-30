import React, { useState } from 'react';
import type { GameAppProps } from '../../hub/types';
import { DuneGame } from './DuneGame';
import type { DuneUprisingState } from './types';

const DuneApp = React.lazy(() => import('./DuneApp').then((m) => ({ default: m.DuneApp })));

interface Place { legacy: boolean; room: string | null; match: DuneUprisingState | null }

/** The game, or its earlier version: for rooms and matches that began with it, and on this device for whoever likes it. */
export const DuneRoot: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [{ legacy, room, match }, go] = useState<Place>({ legacy: false, room: initialRoomCode ?? null, match: null });
  if (!legacy) return <DuneGame initialRoomCode={room} onBackHome={onBackHome} onLegacy={(room, match) => go({ legacy: true, room, match: match ?? null })} />;
  return (
    <React.Suspense fallback={<p role="status" style={{ padding: 24 }}>One moment…</p>}>
      <DuneApp initialRoomCode={room} initialMatch={match} onBackHome={onBackHome} onOtherVersion={(room) => go({ legacy: false, room, match: null })} />
    </React.Suspense>
  );
};
