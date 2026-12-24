import React, { useState } from 'react';
import { BookOpen, Bot, DoorOpen, ScrollText } from 'lucide-react';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { PartyDialog } from '../../hub/PartyDialog';
import { animalsOf, Segment, Stepper } from '../../hub/partyLobby';
import { CHARACTERS, DEFAULT_VILLAGER_NAMES, SCRIPTS } from './data';
import { FACE, plainAbility } from './help';
import { ANIMALS } from './pieces';
import type { BotcSetupConfig, CharacterId, ScriptId } from './types';

/* Who plays, and what: the script, the computer players, the Storyteller and the Travellers. */

export const MIN_VILLAGE = 5;
export const MAX_VILLAGE = 15;
export const MAX_GUESTS = 5;
export const MAX_MEMBERS = 20;

export interface TownSettings {
  scriptId: ScriptId;
  bots: number;
  /** The member who tells the story and does not play. Null: the app does it. */
  storyteller: string | null;
  /** Computer players who join as Travellers */
  guests: number;
}

export const DEFAULT_SETTINGS: TownSettings = { scriptId: 'trouble-brewing', bots: 0, storyteller: null, guests: 0 };

const whole = (value: unknown, max: number) => (typeof value === 'number' ? Math.max(0, Math.min(max, Math.round(value))) : 0);

export function readSettings(lobby: LobbyState): TownSettings {
  const { scriptId, bots, storyteller, guests } = lobby.settings ?? {};
  return {
    scriptId: Object.values(SCRIPTS).find((s) => s.id === scriptId)?.id ?? 'trouble-brewing',
    bots: whole(bots, MAX_VILLAGE),
    storyteller: lobby.members.some((m) => m.clientId === storyteller) ? (storyteller as string) : null,
    guests: whole(guests, MAX_GUESTS),
  };
}

/** The Traveller this member wants to be, if this script has them. */
export function travellerOf(m: LobbyMember | undefined, scriptId: ScriptId): CharacterId | null {
  const id = m?.meta?.travellerId;
  return SCRIPTS[scriptId].travellers.find((c) => c === id) ?? null;
}

/** Everybody who joins, sorted by what they do. */
export function townOf(members: readonly LobbyMember[], settings: TownSettings) {
  const teller = members.find((m) => m.clientId === settings.storyteller) ?? null;
  const people = members.filter((m) => m !== teller);
  const travellers = people.filter((m) => travellerOf(m, settings.scriptId)).length;
  const village = people.length - travellers + settings.bots;
  const guests = travellers + settings.guests;
  return {
    teller, people, village, guests,
    /** People and computers it takes to start, in the way the waiting room counts them */
    needed: MIN_VILLAGE + travellers + (teller ? 1 : 0),
    blockedBy: village > MAX_VILLAGE ? `At most ${MAX_VILLAGE} players. Others can join as Travellers`
      : guests > MAX_GUESTS ? `At most ${MAX_GUESTS} Travellers` : null,
  };
}

type Seat = BotcSetupConfig['seats'][number];

/** People sit all around the table, with the computer players in between. */
export function spread<T>(people: readonly T[], others: readonly T[]): T[] {
  const n = people.length + others.length;
  const rest = [...others];
  const at = new Map(people.map((p, i) => [Math.floor((i * n) / Math.max(1, people.length)), p]));
  return Array.from({ length: n }, (_, i) => at.get(i) ?? rest.shift()!);
}

const GUEST_NAMES = ['Otto', 'Wilma', 'Felix', 'Greta', 'Hugo'];

/** Computer players with names and animals nobody else has. */
export function botSeats(people: readonly Seat[], bots: number, guests: number, scriptId: ScriptId): Seat[] {
  const names = [...DEFAULT_VILLAGER_NAMES, ...GUEST_NAMES].filter((n) => !people.some((p) => p.name.toLowerCase() === n.toLowerCase()));
  const looks = ANIMALS.filter((a) => !people.some((p) => p.look === a.id));
  const roles = SCRIPTS[scriptId].travellers.filter((c) => !people.some((p) => p.travellerId === c));
  return Array.from({ length: bots + guests }, (_, i) => ({
    name: names[i], isAI: true, look: looks[i % looks.length].id, ...(i >= bots && { travellerId: roles[(i - bots) % roles.length] }),
  }));
}

/** The seats around the clock, and which device plays which. */
export function seatsFor(members: readonly LobbyMember[], settings: TownSettings): { seats: Seat[]; owners: Record<string, string> } {
  const { people } = townOf(members, settings);
  const animals = animalsOf(members, ANIMALS, 'look');
  const device = new Map<Seat, string>();
  const humans = people.map((m, i) => {
    const seat: Seat = { name: m.name.trim() || `Player ${i + 1}`, isAI: false, look: animals[members.indexOf(m)].id, travellerId: travellerOf(m, settings.scriptId) ?? undefined };
    device.set(seat, m.clientId);
    return seat;
  });
  const table = spread(humans, botSeats(humans, settings.bots, settings.guests, settings.scriptId));
  const owners: Record<string, string> = {};
  const seats = table.map((seat, i) => {
    const id = `p${i + 1}`;
    if (device.has(seat)) owners[id] = device.get(seat)!;
    return { ...seat, id };
  });
  return { seats, owners };
}

const SCRIPT_NOTE: Record<ScriptId, string> = {
  'trouble-brewing': 'The best one to start with.',
  'bad-moon-rising': 'Many deaths, many secrets. For people who know the game.',
  'sects-and-violets': 'Lots of false information. For people who know the game.',
};

export const TownOptions: React.FC<{
  settings: TownSettings;
  /** Nobody else is here: just this player and the computer. */
  solo?: boolean;
  members?: readonly LobbyMember[];
  readOnly?: boolean;
  /** Solo: tell the story instead of playing */
  tells?: boolean;
  onTells?: (on: boolean) => void;
  onChange: (next: Partial<TownSettings>) => void;
}> = ({ settings, solo, members = [], readOnly, tells, onTells, onChange }) => {
  const people = solo ? (tells ? 0 : 1) : townOf(members, settings).village - settings.bots;
  const least = solo ? MIN_VILLAGE - people : 0;
  const [open, setOpen] = useState(false);
  const teller = members.find((m) => m.clientId === settings.storyteller);
  const travellers = (
    <div className="ct-guests">
      <span><DoorOpen size={18} aria-hidden="true" /> Computer guests</span>
      <Stepper value={settings.guests} min={0} max={MAX_GUESTS} label="computer guests" onChange={(guests) => onChange({ guests })} />
      <small>Extra players with strong abilities, called Travellers. Everybody knows who they are, but not whose side they are on: {SCRIPTS[settings.scriptId].travellers.map((c) => CHARACTERS[c].name).join(', ')}.</small>
    </div>
  );
  return (
    <div className="pl-options ct-options-lobby">
      <div>
        <span><Bot size={18} aria-hidden="true" /> Computer players</span>
        {readOnly ? <b>{settings.bots}</b> : <Stepper value={settings.bots} min={least} max={Math.max(least, MAX_VILLAGE - people)} label="computer players" onChange={(bots) => onChange({ bots })} />}
      </div>
      <div>
        <span><ScrollText size={18} aria-hidden="true" /> Characters</span>
        <Segment label="Characters" readOnly={readOnly} value={settings.scriptId} options={Object.values(SCRIPTS).map((s) => ({ id: s.id, label: s.name }))} onChange={(scriptId) => onChange({ scriptId })} />
        <small>{SCRIPT_NOTE[settings.scriptId]}</small>
      </div>
      {solo ? (
        <div>
          <span><BookOpen size={18} aria-hidden="true" /> You</span>
          <Segment label="What you do" value={tells ? 'tell' : 'play'} options={[{ id: 'play', label: 'Play along' }, { id: 'tell', label: 'Tell the story' }]} onChange={(id) => onTells?.(id === 'tell')} />
          {tells && <small>You are the Storyteller: you see everything, and decide what the app would decide.</small>}
        </div>
      ) : (
        <div>
          <span><BookOpen size={18} aria-hidden="true" /> Who runs the game</span>
          <b>{teller?.name ?? 'The app'}{settings.guests > 0 && <> · {settings.guests} {settings.guests === 1 ? 'guest' : 'guests'}</>}</b>
          {!readOnly && <button type="button" className="pl-btn is-quiet" aria-label="Change who runs the game, or add guests" onClick={() => setOpen(true)}>Change</button>}
        </div>
      )}
      {solo && <details open={settings.guests > 0 || undefined}><summary>Guests</summary>{travellers}</details>}
      {open && (
        <PartyDialog title="Who runs the game, and guests" onClose={() => setOpen(false)} className="ct-pop">
          <h3>Who runs the game?</h3>
          <p>The app can do it all by itself. Somebody who knows the game well can do it, too, as the Storyteller: they see everything and decide small things, but they don’t play.</p>
          <div className="ct-options" role="group" aria-label="Storyteller">
            <button type="button" aria-pressed={!teller} onClick={() => onChange({ storyteller: null })}><b>The app</b><small>Everybody can play</small></button>
            {members.map((m) => <button key={m.clientId} type="button" aria-pressed={m === teller} onClick={() => onChange({ storyteller: m.clientId })}><b>{m.name}</b></button>)}
          </div>
          <h3>Do you want guests?</h3>
          {travellers}
        </PartyDialog>
      )}
    </div>
  );
};

/** For somebody who only stays for a while, or comes as number sixteen. */
export const TravellerPicker: React.FC<{ scriptId: ScriptId; value: CharacterId | null; onPick: (id: CharacterId | null) => void }> = ({ scriptId, value, onPick }) => (
  <details className="ct-traveller" open={Boolean(value) || undefined}>
    <summary>{value ? `You join as a guest: the ${CHARACTERS[value].name}` : 'Can’t stay for the whole game? Join as a guest'}</summary>
    <p>Guests are called Travellers. Everybody sees who you are, but not if you are good or evil, and the game goes on when you leave.</p>
    <div className="ct-options" data-many>
      <button type="button" aria-pressed={!value} onClick={() => onPick(null)}><b>No, play normally</b><small>You get a secret character</small></button>
      {SCRIPTS[scriptId].travellers.map((c) => <button key={c} type="button" aria-pressed={value === c} onClick={() => onPick(c)}><b>{FACE[c]} {CHARACTERS[c].name}</b><small>{plainAbility(c)}</small></button>)}
    </div>
  </details>
);
