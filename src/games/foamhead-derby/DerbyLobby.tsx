import React, { useState } from 'react';
import { Bot, Flag, PlayCircle, Timer } from 'lucide-react';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { PartyDialog } from '../../hub/PartyDialog';
import { Segment, Stepper, type PartyLook } from '../../hub/partyLobby';
import { MAX_PLAYERS, PARTY_MODE_MIN_PLAYERS, PLAYER_COLORS, TOTAL_RACES } from './data';
import { initials } from './pieces';
import { PracticeRace } from './PracticeRace';

export interface DerbySettings {
  bots: number;
  races: number;
  /** True: Auto Dealer flips cards automatically during the race. False: players take turns flipping. */
  autoFlip: boolean;
}

export const readSettings = (lobby: LobbyState): DerbySettings => {
  const { bots, races, autoFlip } = lobby.settings ?? {};
  const open = MAX_PLAYERS - lobby.members.length;
  return {
    bots: typeof bots === 'number' ? Math.max(0, Math.min(open, Math.round(bots))) : 0,
    races: races === 1 ? 1 : TOTAL_RACES,
    autoFlip: Boolean(autoFlip),
  };
};

export const lookOf = (member: Pick<LobbyMember, 'name'>, index: number): PartyLook => ({
  badge: initials(member.name || '?'),
  color: PLAYER_COLORS[index % PLAYER_COLORS.length],
});

/** Computer players, match length, and card flip mode (Auto Dealer vs manual turn flips). */
export const DerbyOptions: React.FC<{
  settings: DerbySettings;
  people: number;
  minBots?: number;
  readOnly?: boolean;
  onChange: (next: Partial<DerbySettings>) => void;
}> = ({ settings, people, minBots = 0, readOnly, onChange }) => {
  const total = people + settings.bots;
  return (
  <div className="pl-options">
    <div>
      <span><Bot size={18} aria-hidden="true" /> Computer players</span>
      {readOnly ? (
        <b>{settings.bots}</b>
      ) : (
        <Stepper
          value={settings.bots}
          min={minBots}
          max={MAX_PLAYERS - people}
          label="computer players"
          onChange={(bots) => onChange({ bots })}
        />
      )}
    </div>
    <div>
      <span><Timer size={18} aria-hidden="true" /> Length</span>
      <Segment
        label="Length of the game"
        readOnly={readOnly}
        value={settings.races}
        options={[
          { id: TOTAL_RACES, label: `${TOTAL_RACES} races (full game)` },
          { id: 1, label: '1 race (quick)' },
        ]}
        onChange={(races) => onChange({ races })}
      />
    </div>
    <div>
      <span><PlayCircle size={18} aria-hidden="true" /> Card flips</span>
      <Segment
        label="Racing card flip mode"
        readOnly={readOnly}
        value={settings.autoFlip ? 'auto' : 'manual'}
        options={[
          { id: 'manual' as const, label: 'Players take turns' },
          { id: 'auto' as const, label: 'Auto dealer' },
        ]}
        onChange={(mode) => onChange({ autoFlip: mode === 'auto' })}
      />
    </div>
    {total >= PARTY_MODE_MIN_PLAYERS && (
      <p className="fd-party-note">
        <b>9+ Player Party Mode</b> activates automatically with {total} players — simultaneous Mascot + YES/NO bets, split pots ($18 / $12 / $6 / $18), no card sneaking.
      </p>
    )}
  </div>
  );
};

/** A short practice race to see swerves, collisions, DQs, and green cards before starting. */
export const PracticeButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="pl-btn" onClick={() => setOpen(true)}>
        <Flag size={18} /> Try a practice race
      </button>
      {open && (
        <PartyDialog title="Practice race" onClose={() => setOpen(false)} maxWidth={680} className="fd-pop">
          <PracticeRace onDone={() => setOpen(false)} />
        </PartyDialog>
      )}
    </>
  );
};
