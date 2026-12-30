import React from 'react';
import { Bot, Map as MapIcon, Sparkles } from 'lucide-react';
import type { LobbyState } from '../../hub/lanSync';
import { Segment, Stepper } from '../../hub/partyLobby';
import { MAX_PLAYERS, MIN_PLAYERS } from './data';
import { OnBoard } from './Secrets';
import type { JourneyType } from './types';

export interface KrakenSettings {
  bots: number;
  /** Null: whatever suits the number of players. */
  journey: JourneyType | null;
  /** Deal optional one-time Character ability cards. */
  useCharacters: boolean;
}

export const readSettings = (lobby: LobbyState): KrakenSettings => {
  const { bots, journey, useCharacters } = lobby.settings ?? {};
  return {
    bots: typeof bots === 'number' ? Math.max(0, Math.min(MAX_PLAYERS - lobby.members.length, Math.round(bots))) : 0,
    journey: journey === 'quick' || journey === 'long' ? journey : null,
    useCharacters: typeof useCharacters === 'boolean' ? useCharacters : true,
  };
};

export const journeyFor = (settings: KrakenSettings, crew: number): JourneyType => settings.journey ?? (crew <= 7 ? 'quick' : 'long');

export const KrakenOptions: React.FC<{ settings: KrakenSettings; people: number; minBots?: number; readOnly?: boolean; onChange: (next: Partial<KrakenSettings>) => void }> = ({
  settings, people, minBots = 0, readOnly, onChange,
}) => (
  <div className="pl-options ftk-options">
    <div>
      <span><Bot size={18} aria-hidden="true" /> Computer players</span>
      {readOnly ? <b>{settings.bots}</b> : <Stepper value={settings.bots} min={minBots} max={MAX_PLAYERS - people} label="computer players" onChange={(bots) => onChange({ bots })} />}
    </div>
    <div>
      <span><MapIcon size={18} aria-hidden="true" /> Trip</span>
      <Segment
        label="Length of the trip" readOnly={readOnly} value={journeyFor(settings, people + settings.bots)}
        options={[{ id: 'quick' as const, label: 'Short, best for 5 to 7' }, { id: 'long' as const, label: 'Long, best for 7 to 11' }]}
        onChange={(journey) => onChange({ journey })}
      />
    </div>
    <div>
      <span><Sparkles size={18} aria-hidden="true" /> Character cards</span>
      <Segment
        label="Character ability cards" readOnly={readOnly} value={settings.useCharacters ? 'on' : 'off'}
        options={[{ id: 'on' as const, label: 'On' }, { id: 'off' as const, label: 'Off' }]}
        onChange={(val) => onChange({ useCharacters: val === 'on' })}
      />
    </div>
    {people + settings.bots >= MIN_PLAYERS && <div><span>On board</span><OnBoard crew={people + settings.bots} /></div>}
  </div>
);
