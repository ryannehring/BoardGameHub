import React from 'react';
import { DIU_TOKEN_ASSETS } from '../assets';
import type { PostId } from '../six/types';
import { colorOf, nameOf, spaceFacts, type AnyState, type Seat, type SpaceKey } from './facts';

/** What both boards have in common. Places are pixels of the board picture, drawn in percent of it. */

type Point = [number, number];
type Box = [number, number, number, number];
export const placesOn = (w: number, h: number) => ({
  at: ([x, y]: Point): React.CSSProperties => ({ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }),
  box: ([l, t, r, b]: Box): React.CSSProperties => ({ left: `${(l / w) * 100}%`, top: `${(t / h) * 100}%`, width: `${((r - l) / w) * 100}%`, height: `${((b - t) / h) * 100}%` }),
});

export interface BoardProps<S> {
  s: S;
  /** The spaces that the chosen card can go to, and the one the keyboard is on. */
  legal: ReadonlySet<SpaceKey>;
  focus: SpaceKey | null;
  /** Posts that can be chosen now. */
  posts: ReadonlySet<PostId>;
  /** Something covers the board: the pieces set off when it is gone. */
  hold: boolean;
  onSpace: (id: SpaceKey) => void;
  onHover: (id: SpaceKey | null) => void;
  onPost: (id: PostId) => void;
  onContract: (id: string) => void;
  onConflict: () => void;
}

export const Spaces: React.FC<Pick<BoardProps<AnyState>, 's' | 'legal' | 'focus' | 'onSpace' | 'onHover'> & { ids: readonly SpaceKey[]; styleOf: (id: SpaceKey) => React.CSSProperties }> = ({
  s, legal, focus, onSpace, onHover, ids, styleOf,
}) => (
  <>
    {ids.map((id) => {
      const x = spaceFacts(s, id);
      return (
        <button
          key={id} type="button" data-space={id} style={styleOf(id)} className={`dsx-space ${legal.has(id) ? 'is-legal' : ''} ${focus === id ? 'is-focus' : ''}`}
          aria-label={`${x.name}. ${x.text} ${x.price ? `It costs ${x.price}.` : ''}`} onClick={() => onSpace(id)} onMouseEnter={() => onHover(id)} onMouseLeave={() => onHover(null)}
        />
      );
    })}
  </>
);

export const SpyPosts: React.FC<Pick<BoardProps<AnyState>, 's' | 'posts' | 'onPost'> & { spots: Partial<Record<PostId, Point>>; names: Partial<Record<PostId, string>>; at: (p: Point) => React.CSSProperties }> = ({
  s, posts, onPost, spots, names, at,
}) => (
  <>
    {(Object.keys(spots) as PostId[]).map((id) => {
      const here = s.posts[id] ?? [];
      const style = at(spots[id]!);
      return (
        <React.Fragment key={id}>
          {posts.has(id) && <button type="button" className="dsx-post" style={style} aria-label={`Place for a Spy: ${names[id]}`} onClick={() => onPost(id)} />}
          {here.length > 0 && (
            <span className="dsx-spies" style={style}>
              {here.map((seat) => (
                <span key={seat} className="dsx-spy" style={seatVar(s, seat)} data-glide={`spy-${seat}-${id}`} data-glide-from={`seat-${seat}`}>
                  <img src={DIU_TOKEN_ASSETS.spy} alt={`A Spy of ${nameOf(s, seat)}`} />
                </span>
              ))}
            </span>
          )}
        </React.Fragment>
      );
    })}
  </>
);

export const seatVar = (s: AnyState, seat: Seat) => ({ ['--seat' as string]: colorOf(s.mode, seat) });

const Men: React.FC<{ n: number; src: string; glide: string; from?: string }> = ({ n, src, glide, from }) => (
  <span className="dsx-men">
    {Array.from({ length: n }, (_, i) => <img key={i} src={src} alt="" data-glide={`${glide}-${i}`} data-glide-from={from} />)}
    <b>{n}</b>
  </span>
);

/** Troops at home and in the fight. Each is a figure of its own, so that everybody sees them go. */
export const Troops: React.FC<{ s: AnyState; seat: Seat; home: React.CSSProperties; fight: React.CSSProperties }> = ({ s, seat, home, fight }) => {
  const p = s.players[seat]!;
  return (
    <>
      <span className="dsx-force" style={{ ...home, ...seatVar(s, seat) }} data-glide-spot={`home-${seat}`}>
        {p.garrison > 0 && <Men n={p.garrison} src={DIU_TOKEN_ASSETS.troop} glide={`home-${seat}`} from={`seat-${seat}`} />}
      </span>
      {(p.troops > 0 || p.worms > 0) && (
        <span className="dsx-force is-conflict" style={{ ...fight, ...seatVar(s, seat) }}>
          {p.troops > 0 && <Men n={p.troops} src={DIU_TOKEN_ASSETS.troop} glide={`fight-${seat}`} from={`home-${seat}`} />}
          {p.worms > 0 && <Men n={p.worms} src={DIU_TOKEN_ASSETS.sandworm} glide={`worm-${seat}`} />}
        </span>
      )}
    </>
  );
};
