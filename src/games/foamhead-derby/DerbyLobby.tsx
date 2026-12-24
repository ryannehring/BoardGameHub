import React, { useState } from 'react';
import { Bot, Flag, Timer } from 'lucide-react';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { PartyDialog } from '../../hub/PartyDialog';
import { Segment, Stepper, type PartyLook } from '../../hub/partyLobby';
import { MAX_PLAYERS, PLAYER_COLORS, TOTAL_RACES } from './data';
import { initials } from './pieces';
import { PracticeRace } from './PracticeRace';

export interface DerbySettings {
  bots: number;
  races: number;
}

export const readSettings = (lobby: LobbyState): DerbySettings => {
  const { bots, races } = lobby.settings ?? {};
  const open = MAX_PLAYERS - lobby.members.length;
  return {
    bots: typeof bots === 'number' ? Math.max(0, Math.min(open, Math.round(bots))) : 0,
    races: races === 1 ? 1 : TOTAL_RACES,
  };
};

export const lookOf = (member: Pick<LobbyMember, 'name'>, index: number): PartyLook => ({
  badge: initials(member.name || '?'), color: PLAYER_COLORS[index % PLAYER_COLORS.length],
});

/** Computer players and match length. Used on the TV, by a host without one, and for a game alone. */
export const DerbyOptions: React.FC<{ settings: DerbySettings; people: number; minBots?: number; readOnly?: boolean; onChange: (next: Partial<DerbySettings>) => void }> = ({
  settings, people, minBots = 0, readOnly, onChange,
}) => (
  <div className="pl-options">
    <div>
      <span><Bot size={18} aria-hidden="true" /> Computer players</span>
      {readOnly ? <b>{settings.bots}</b> : <Stepper value={settings.bots} min={minBots} max={MAX_PLAYERS - people} label="computer players" onChange={(bots) => onChange({ bots })} />}
    </div>
    <div>
      <span><Timer size={18} aria-hidden="true" /> Length</span>
      <Segment
        label="Length of the game" readOnly={readOnly} value={settings.races}
        options={[{ id: TOTAL_RACES, label: `${TOTAL_RACES} races, about 30 minutes` }, { id: 1, label: '1 race, about 10' }]}
        onChange={(races) => onChange({ races })}
      />
    </div>
  </div>
);

/** A race to try alone while the others are still finding the room. */
export const PracticeButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pl-btn" onClick={() => setOpen(true)}><Flag size={18} /> Try a practice race</button>
      {open && <PartyDialog title="Practice race" onClose={() => setOpen(false)} maxWidth={620} className="fd-pop"><PracticeRace onDone={() => setOpen(false)} /></PartyDialog>}
    </>
  );
};
