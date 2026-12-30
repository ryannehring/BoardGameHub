import type { MovePreview } from './engine';
import type { PlayerId } from './types';

/** What both drawings of the time track need: the whole board, and the strip on a phone. */
export interface TrackProps {
  /** Where each token stands. While a move is told, it walks from space to space. */
  at: Record<PlayerId, number>;
  /** Whose token is on the way right now. */
  walker: PlayerId | null;
  /** On one space, the token that came last lies on top. */
  top: PlayerId;
  /** Brown squares whose free patch is gone. */
  claimed: readonly number[];
  /** The red rosette: here the Automa gets the 7 by 7. */
  marker: number | null;
  /** A few words beside the token that walks. */
  bubble?: string;
  /** Where a move would lead. */
  path: { by: PlayerId; move: MovePreview } | null;
}
