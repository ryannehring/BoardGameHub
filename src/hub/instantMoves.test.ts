import { describe, expect, it } from 'vitest';
import { createInstantMoves } from './instantMoves';
import type { MoveResult, RoomSyncPayload } from './lanSync';

const board = (version: number, state: number): RoomSyncPayload<number> => ({
  roomId: 'R', instanceId: 'i', gameType: 'g', phase: 'playing', version, lobby: null, state, seatOwners: {}, connectedClients: 1,
});

function table() {
  let server = board(1, 0);
  const shown: Array<number | null> = [];
  const errors: Array<string | null> = [];
  const replies: Array<(result: MoveResult<number>) => void> = [];
  const moves = createInstantMoves<number>({
    latest: () => server,
    commit: () => new Promise((resolve) => replies.push(resolve)),
    accept: (snapshot) => { if (snapshot.version > server.version) server = snapshot; },
    show: (snapshot) => shown.push(snapshot.state),
    setError: (error) => errors.push(error),
  });
  const reply = async (result: MoveResult<number>) => {
    replies.shift()!(result);
    await new Promise((r) => setTimeout(r));
  };
  return { moves, shown, errors, replies, reply, push: (next: RoomSyncPayload<number>) => { server = next; } };
}
const add = (n: number) => (s: number) => s + n;

describe('instant moves', () => {
  it('shows a move at once and does not redraw when the server agrees', async () => {
    const t = table();
    t.moves.move(add(5));
    expect(t.shown).toEqual([5]);
    expect(t.moves.pending()).toBe(true);
    await t.reply({ snapshot: board(2, 5) });
    expect(t.shown).toEqual([5]);
    expect(t.moves.pending()).toBe(false);
  });

  it('saves quick moves one after the other', async () => {
    const t = table();
    t.moves.move(add(5));
    t.moves.move(add(1));
    expect(t.shown).toEqual([5, 6]);
    expect(t.replies).toHaveLength(1);
    await t.reply({ snapshot: board(2, 5) });
    expect(t.replies).toHaveLength(1);
    await t.reply({ snapshot: board(3, 6) });
    expect(t.shown).toEqual([5, 6]);
  });

  it('goes back to the real board when a move is refused, dropping moves made on top of it', async () => {
    const t = table();
    t.moves.move(add(5));
    t.moves.move(add(1));
    await t.reply({ snapshot: board(2, 40), error: 'changed' });
    expect(t.replies).toHaveLength(0);
    expect(t.errors).toEqual(['changed']);
    expect(t.shown).toEqual([5, 6, 40]);
  });

  it('says nothing about a computer player’s move that somebody else was quicker with', async () => {
    const t = table();
    t.moves.move(add(5), undefined, true);
    await t.reply({ snapshot: board(2, 40), error: 'changed' });
    expect(t.errors).toEqual([]);
    expect(t.shown).toEqual([5, 40]);
    // The player's own tap on top of it is another matter.
    t.moves.move(add(1));
    await t.reply({ snapshot: board(3, 50), error: 'changed' });
    expect(t.errors).toEqual(['changed']);
  });

  it('tells a player whose tap was lost together with a computer player’s move', async () => {
    const t = table();
    t.moves.move(add(5), undefined, true);
    t.moves.move(add(1));
    await t.reply({ snapshot: board(2, 40), error: 'changed' });
    expect(t.errors).toEqual(['changed']);
    expect(t.shown).toEqual([5, 6, 40]);
  });

  it('does not save a queued move onto a board someone else has changed', async () => {
    const t = table();
    t.moves.move(add(5));
    t.moves.move(add(1));
    t.push(board(3, 105));
    await t.reply({ snapshot: board(2, 5) });
    expect(t.replies).toHaveLength(0);
    expect(t.errors[0]).toContain('moved on');
    expect(t.shown.at(-1)).toBe(105);
  });
});
