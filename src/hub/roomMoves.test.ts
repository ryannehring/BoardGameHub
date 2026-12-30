import { afterEach, describe, expect, it, vi } from 'vitest';
import { commitRoomMove, pushRoomState, type RoomSyncPayload } from './lanSync';
import { applyPatch, fingerprint } from './statePatch';
import {
  commitBuildChoice, createTagTeamGame, enterBuildPhase, isFightRoundFinished, resolveNextClash,
} from '../games/tag-team/tagTeamEngine';
import { keepTrying } from './useRoomMoves';

function room<T>(state: T, version = 5): RoomSyncPayload<T> {
  return {
    roomId: 'ARENA', instanceId: 'first-table', gameType: 'tag-team', phase: 'playing',
    state, version, lobby: null, seatOwners: { p_1: 'blue', p_2: 'red' }, connectedClients: 2,
  };
}

afterEach(() => vi.unstubAllGlobals());

it('sends the revision of the board on which the player acted', async () => {
  let submitted;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    submitted = JSON.parse(String(init.body));
    return Response.json(room({ turn: 2 }, 6));
  });
  const base = room({ turn: 1 });
  await pushRoomState(base.roomId, { turn: 2 }, 'blue', base);
  expect(submitted).toMatchObject({ instanceId: 'first-table', baseVersion: 5, clientId: 'blue' });
});

it('keeps both simultaneous Tag Team builds and advances the round exactly once', async () => {
  let game = createTagTeamGame({ players: [
    { name: 'Blue', fighterIds: ['joan', 'ching-shih'] },
    { name: 'Red', fighterIds: ['bodvar', 'wong-fei-hung'] },
  ] });
  while (!isFightRoundFinished(game)) game = resolveNextClash(game);
  const base = room(JSON.parse(JSON.stringify(enterBuildPhase(game))) as typeof game);
  let saved = base;
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const move = JSON.parse(String(init.body));
    if (move.baseVersion !== saved.version) {
      return Response.json({ error: 'Board changed', snapshot: saved }, { status: 409 });
    }
    saved = room(applyPatch(saved.state, move.patch) as typeof game, saved.version + 1);
    expect(fingerprint(saved.state)).toBe(move.hash);
    return Response.json(saved);
  });
  const picks = base.state!.players.map(player => player.buildOptions[0]);
  const results = await Promise.all(([0, 1] as const).map(side =>
    commitRoomMove(base, side === 0 ? 'blue' : 'red',
      state => commitBuildChoice(state, side, picks[side], 0),
      (before, current) => current.phase === 'build' && current.round === before.round)
  ));
  expect(results.every(result => !result.error)).toBe(true);
  expect(saved.state!.phase).toBe('fight');
  expect(saved.state!.round).toBe(game.round + 1);
  expect(saved.state!.players.map(player => player.fightDeck[0].cardId)).toEqual(picks);
  expect(saved.version).toBe(base.version + 2);
});

it('shows the current board and asks the player to retry an incompatible move', async () => {
  const base = room({ turn: 1 });
  const advanced = room({ turn: 2 }, 6);
  const fetcher = vi.fn(async () => Response.json({ error: 'Board changed', snapshot: advanced }, { status: 409 }));
  vi.stubGlobal('fetch', fetcher);
  const result = await commitRoomMove(base, 'blue', () => ({ turn: 3 }));
  expect(result.snapshot).toEqual(advanced);
  expect(result.error).toBeTruthy();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('goes back to the newest board when that one does not allow the step any more', async () => {
  const base = room({ standIn: '' });
  const taken = room({ standIn: 'computer' }, 6);
  vi.stubGlobal('fetch', async () => Response.json({ error: 'Board changed', snapshot: taken }, { status: 409 }));
  const quietly = vi.spyOn(console, 'warn').mockImplementation(() => {});
  // Two people let the computer play for the same friend at the same moment. The second one must not be stuck.
  const result = await commitRoomMove(base, 'blue', (state) => {
    if (state.standIn) throw new Error('The computer plays this seat already.');
    return { standIn: 'computer' };
  }, () => true);
  expect(result.snapshot).toEqual(taken);
  expect(result.error).toBeTruthy();
  quietly.mockRestore();
});

describe('without a connection', () => {
  const window = new EventTarget();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  it('keeps what somebody taps, says so, and sends the same move once there is a connection', async () => {
    vi.stubGlobal('window', window);
    let online = false;
    const sent: Array<{ moveId: string }> = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      if (!online) throw new TypeError('Failed to fetch');
      return Response.json(room({ turn: 2 }, 6));
    });
    const base = room({ turn: 1 });
    const stuck: boolean[] = [];
    const saved = keepTrying((signal) => commitRoomMove(base, 'blue', () => ({ turn: 2 }), undefined, signal, 'move-1'), (on) => stuck.push(on));
    await settle();
    expect(stuck).toEqual([true]);
    online = true;
    window.dispatchEvent(new Event('online'));
    expect(await saved).toEqual({ snapshot: room({ turn: 2 }, 6) });
    expect(stuck.at(-1)).toBe(false);
    expect(sent.map((m) => m.moveId)).toEqual(['move-1', 'move-1']);
  });

  it('stops trying when the player leaves the room, and never repeats a move that was refused', async () => {
    vi.stubGlobal('window', window);
    const fetcher = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', fetcher);
    const leave = new AbortController();
    const base = room({ turn: 1 });
    const saved = keepTrying((signal) => commitRoomMove(base, 'blue', () => ({ turn: 2 }), undefined, signal, 'move-2'), () => {}, leave.signal);
    await settle();
    leave.abort();
    await saved;
    expect(fetcher).toHaveBeenCalledTimes(1);
    const refused = vi.fn(async () => Response.json({ error: 'Claim a seat first.' }, { status: 403 }));
    vi.stubGlobal('fetch', refused);
    expect((await keepTrying((signal) => commitRoomMove(base, 'blue', () => ({ turn: 2 }), undefined, signal, 'move-3'), () => {})).error).toBe('Claim a seat first.');
    expect(refused).toHaveBeenCalledTimes(1);
  });
});
