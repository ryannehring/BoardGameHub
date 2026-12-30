import React from 'react';
import type { LobbyMember } from '../../hub/lanSync';
import { animalsOf } from '../../hub/partyLobby';
import type { RoomSeat } from '../../hub/tableRoom';
import { isMadeUp, listNames } from '../../hub/words';
import { PLAYER_COLORS } from './data';

/** Where the room keeps the color that somebody has picked. */
export const COLOR_KEY = 'colorId';
/** The hub’s lobby hands out emblems by itself, so that everybody has one from the start. */
export const COLORS = PLAYER_COLORS.map(({ id, name, emblem }) => ({ id, label: name, emoji: emblem }));

const colorsOf = (members: readonly LobbyMember[]) => animalsOf(members, COLORS, COLOR_KEY).map((own) => PLAYER_COLORS.find((c) => c.id === own.id)!);

/** Everybody plays with their own color. The computer players get what is left. */
export function seatsWithColors(seats: readonly RoomSeat[]) {
  const people = seats.flatMap((s) => (s.member ? [s.member] : []));
  const own = new Map(colorsOf(people).map((color, i) => [people[i].clientId, color.id]));
  const free = PLAYER_COLORS.map((c) => c.id).filter((id) => ![...own.values()].includes(id));
  return seats.map(({ name, isAi, clientId }, i) => ({ id: `p_${i + 1}`, name, isAi, clientId, colorId: (clientId && own.get(clientId)) || free.shift() || PLAYER_COLORS[0].id }));
}

/** How somebody looks in the waiting room. */
export const lookIn = (members: readonly LobbyMember[]) => (member: LobbyMember) => {
  const color = colorsOf(members)[members.findIndex((m) => m.clientId === member.clientId)];
  return color ? { emoji: color.emblem, color: color.hex } : {};
};

export const ColorPicker: React.FC<{ members: readonly LobbyMember[]; clientId: string; onPick: (id: string) => void }> = ({ members, clientId, onPick }) => {
  const own = colorsOf(members);
  const mine = own[members.findIndex((m) => m.clientId === clientId)];
  const others = members.filter((m) => m.clientId !== clientId && m.meta?.[COLOR_KEY]);
  const owner = (id: string) => others.find((m) => m.meta![COLOR_KEY] === id);
  return (
    <section className="pl-picks ma-colors">
      <h2>Pick your color</h2>
      <div role="group" aria-label="Pick your color">
        {PLAYER_COLORS.map((c) => (
          <button
            key={c.id} type="button" aria-pressed={c === mine} aria-label={c.name} disabled={Boolean(owner(c.id))}
            style={{ background: c.hex }} onClick={() => onPick(c.id)}
          >{c.emblem}</button>
        ))}
      </div>
      {others.length > 0 && <p>Taken by {listNames(others.map((m) => (isMadeUp(m.name) ? 'somebody new' : m.name)))}</p>}
    </section>
  );
};
