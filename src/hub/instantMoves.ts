import type { CanReplayMove, MoveResult, RoomSyncPayload } from './lanSync';

interface InstantMovesOptions<T> {
  /** The newest board the server has confirmed. */
  latest: () => RoomSyncPayload<T> | null;
  commit: (base: RoomSyncPayload<T>, update: (state: T) => T, canReplay?: CanReplayMove<T>) => Promise<MoveResult<T>>;
  /** Records a confirmed board. It must not reach the screen while `pending()`. */
  accept: (snapshot: RoomSyncPayload<T>) => void;
  show: (snapshot: RoomSyncPayload<T>) => void;
  setError: (error: string | null) => void;
}

const sameBoard = <T>(a: RoomSyncPayload<T>, b: RoomSyncPayload<T>) =>
  JSON.stringify([a.phase, a.state, a.lobby, a.seatOwners]) === JSON.stringify([b.phase, b.state, b.lobby, b.seatOwners]);

/**
 * Shows this device's own moves at once and saves them in the background, one at a time. If one
 * can't be saved, the screen goes back to the server's board and the moves made on top of it are dropped.
 * The board that was shown is the one saved, so the two can't differ unless someone else moved first.
 */
export function createInstantMoves<T>({ latest, commit, accept, show, setError }: InstantMovesOptions<T>) {
  interface Move {
    from: T;
    /** What `update` made of `from`: already on screen. */
    to: T;
    update: (state: T) => T;
    canReplay?: CanReplayMove<T>;
    /** Nobody has tapped this, so nobody hears that it did not work. */
    quiet: boolean;
  }
  let shown: RoomSyncPayload<T> | null = null;
  let waiting: Move[] = [];
  let session = 0;

  async function save() {
    const mine = session;
    let savedVersion: number | null = null;
    for (let move = waiting.shift(); move; move = waiting.shift()) {
      const base = latest();
      if (!base) break;
      let result: MoveResult<T>;
      const overtaken = savedVersion !== null && base.version !== savedVersion;
      if (overtaken && (base.state === null || !move.canReplay?.(move.from, base.state))) {
        result = { error: 'The game moved on before your move arrived. Look at it again, and try once more.' };
      } else {
        const { from, to, update } = move;
        result = await commit(base, (state) => (state === from ? to : update(state)), move.canReplay);
      }
      if (mine !== session) return;
      if (result.snapshot) {
        accept(result.snapshot);
        savedVersion = result.snapshot.version;
      }
      if (result.error) {
        // Somebody's own taps on top of a computer player's move are lost with it.
        if (!move.quiet || waiting.some((m) => !m.quiet)) setError(result.error);
        waiting = [];
      }
    }
    const guess = shown;
    const actual = latest();
    shown = null;
    waiting = [];
    if (actual && !(guess && sameBoard(guess, actual))) show(actual);
  }

  return {
    pending: () => shown !== null,
    move(update: (state: T) => T, canReplay?: CanReplayMove<T>, quiet = false) {
      const from = shown ?? latest();
      if (!from || from.phase !== 'playing' || from.state === null) return;
      let next: T;
      try {
        next = update(from.state);
      } catch (error) {
        // An illegal move leaves the board as it is.
        console.warn(error);
        return;
      }
      if (next === from.state) return;
      const idle = shown === null;
      waiting.push({ from: from.state, to: next, update, canReplay, quiet });
      shown = { ...from, state: next };
      show(shown);
      if (idle) void save();
    },
    /** Forget everything, e.g. when leaving the room. */
    reset() {
      session += 1;
      shown = null;
      waiting = [];
    },
  };
}
