/** Who plays a seat: a person, a computer player, or the computer for a person who is away. Pure, for both engines. */
import { distinctNames } from '../../../hub/words';
import type { SeatChange } from '../six/types';

export interface Sitter {
  name: string;
  human: boolean;
  standIn?: boolean;
}

/** Whether the computer decides for this seat now. */
export const byComputer = (p: Sitter): boolean => !p.human || Boolean(p.standIn);

/** Changes who plays a seat and returns the line for the log. Null when nothing changes. */
export function changeSeat(players: Sitter[], a: SeatChange): string | null {
  const p = players[a.seat];
  if (!p) return null;
  if (a.type === 'stand-in') {
    if (!p.human || Boolean(p.standIn) === a.on) return null;
    p.standIn = a.on || undefined;
    return a.on ? `${p.name} is away. The computer plays for them` : `${p.name} plays again`;
  }
  // Nobody takes a seat from a person.
  if (p.human) return null;
  const before = p.name;
  const others = players.filter((x) => x !== p).map((x) => x.name);
  p.name = distinctNames([...others, a.name.trim() || before]).pop()!;
  p.human = true;
  return `${p.name} plays for ${before} now`;
}
