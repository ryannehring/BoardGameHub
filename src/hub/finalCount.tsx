import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import type { GameMenuTheme } from './GameMenu';
import { useMatchMemory } from './partyCoach';
import { holdTaps, windowIsOnTop } from './taps';
import { useModalFocusTrap } from './useModalFocusTrap';
import { listNames } from './words';
import { useSteps } from './useSteps';
import './gameMenu.css';
import './tableCoach.css';
import './finalCount.css';

/*
 * The end of a game that is decided by points. Nobody can read a full table and enjoy the moment, so the
 * points come in one kind after the other, the lines overtake each other, and only then there is a winner.
 */

export interface CountRow {
  /** What is counted now: "Bears", "Points during the game". */
  label: string;
  /** How these points come about, in a few words. */
  note?: string;
  image?: string;
  /** By player id. Kinds nobody has points for are left out. */
  points: Readonly<Record<string, number>>;
}

export interface CountPlayer { id: string; name: string; color?: string; image?: string }

/** The move that ended the game stays in sight first. */
const LAST_MOVE_MS = 1600;
const INTRO_MS = 1300;
/** One kind of points: read what it is, watch the bars, see who is ahead. */
const rowMs = (players: number) => 2000 + 250 * players;
const DRUMS_MS = 1700;
/** A shared screen goes on to the full table by itself, because nobody taps there. */
const TV_WINNER_MS = 12_000;
/** A tap this soon was meant for the move that ended the game. */
const JUST_OPENED_MS = 600;

const sum = (rows: readonly CountRow[], id: string) => rows.reduce((n, r) => n + (r.points[id] ?? 0), 0);
const points = (n: number) => `${n} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

/** What the winner's screen says. The points come with it, and a tie-break when it was one. */
export function winnerText(players: readonly CountPlayer[], rows: readonly CountRow[], winners: readonly string[], meId: string | null, reason?: string): { title: string; text: string } {
  const total = new Map(players.map((p) => [p.id, sum(rows, p.id)]));
  const names = [...winners].sort((a, b) => Number(b === meId) - Number(a === meId)).map((id) => (id === meId ? 'You' : players.find((p) => p.id === id)?.name ?? ''));
  const best = total.get(winners[0]) ?? 0;
  const next = players.filter((p) => !winners.includes(p.id)).sort((a, b) => total.get(b.id)! - total.get(a.id)!)[0];
  const ahead = next ? best - total.get(next.id)! : 0;
  const me = meId !== null && !winners.includes(meId) && total.has(meId)
    ? ` You came ${ordinal(1 + players.filter((p) => total.get(p.id)! > total.get(meId)! || winners.includes(p.id) && total.get(p.id) === total.get(meId)).length)} with ${total.get(meId)}.`
    : '';
  return {
    title: winners.length > 1 ? `${listNames(names)} share the win!` : names[0] === 'You' ? 'You win!' : `${names[0]} wins!`,
    text: `${points(best)}${reason ? `. ${reason.replace(/[.!]?$/, '.')}` : ahead > 0 ? `, ${ahead} more than ${next.id === meId ? 'you' : next.name}.` : '.'}${me}`,
  };
}

/** A number that climbs to its new value, so that the eye can follow. */
const Climb: React.FC<{ to: number }> = ({ to }) => {
  const [n, setN] = useState(to);
  const from = useRef(to);
  useEffect(() => {
    const start = from.current;
    from.current = to;
    if (start === to) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    const began = performance.now() + 550;
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - began) / 750));
      setN(Math.round(start + (to - start) * part));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => { cancelAnimationFrame(frame); setN(to); };
  }, [to]);
  return <b>{n}</b>;
};

const Face: React.FC<{ player: CountPlayer }> = ({ player: { name, color, image } }) => (
  <span className="fc-face" style={{ '--c': color ?? 'var(--hm-icon, #e2c57e)' } as React.CSSProperties}>{image ? <img src={image} alt="" /> : [...name.trim()].slice(0, 2).join('').toUpperCase()}</span>
);

/** Every number. One column for each player, so that all the totals fit on a small phone. */
const AllPoints: React.FC<{ players: readonly CountPlayer[]; rows: readonly CountRow[]; winners: readonly string[]; meId: string | null }> = ({ players, rows, winners, meId }) => (
  <div className="fc-table">
    <table data-many={players.length > 4 || undefined}>
      <thead><tr><td />{players.map((p) => <th key={p.id} scope="col"><Face player={p} /><span>{p.id === meId ? 'You' : p.name}</span></th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th>{players.map((p) => <td key={p.id}>{r.points[p.id] ?? 0}</td>)}</tr>)}</tbody>
      <tfoot><tr><th scope="row">Total</th>{players.map((p) => <td key={p.id} data-won={winners.includes(p.id) || undefined}>{sum(rows, p.id)}</td>)}</tr></tfoot>
    </table>
  </div>
);

export interface FinalCountProps {
  /** Names this match, such as its seed: a page that is reloaded goes on where the others are. */
  match: string | number;
  players: readonly CountPlayer[];
  /** In the order in which they are told. Put what decides the game last. */
  rows: readonly CountRow[];
  winners: readonly string[];
  /** Why they won, when points alone do not say it: "Rose has more pine cones". */
  reason?: string;
  meId?: string | null;
  theme?: GameMenuTheme;
  /** A shared screen has no buttons, and shows every number by itself after a while. */
  tv?: boolean;
  /** What to do next: <NextGame>. */
  next?: React.ReactNode;
  /** Instead of the plain table of all points. */
  table?: React.ReactNode;
}

export const FinalCount: React.FC<FinalCountProps> = ({ match, players, rows, winners, reason, meId = null, theme, tv = false, next, table }) => {
  // With the points: the same seed can be played again, and that is another count.
  const id = `${match} ${rows.map((r) => players.map((p) => r.points[p.id] ?? 0)).join()}`;
  const [view, setView] = useMatchMemory<'winner' | 'points' | 'board'>('bgh.finalView', id, 'winner');
  const kinds = rows.filter((r) => players.some((p) => r.points[p.id]));
  const steps = [{ ms: LAST_MOVE_MS }, { ms: INTRO_MS }, ...kinds.map(() => ({ ms: rowMs(players.length) })), { ms: DRUMS_MS }, { ms: 0 }];
  const last = steps.length - 1;
  const [at, jump] = useSteps('bgh.finalCount', id, steps);
  const over = at === last;
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    openedAt.current = performance.now();
    if (at > 0 && !windowIsOnTop()) holdTaps(JUST_OPENED_MS);
  }, [match, at === 0]);
  useEffect(() => {
    if (!tv || !over || view !== 'winner') return;
    const timer = window.setTimeout(() => setView('points'), TV_WINNER_MS);
    return () => window.clearTimeout(timer);
  }, [tv, over, view]);
  const rootRef = useRef<HTMLElement>(null);
  useModalFocusTrap(at > 0 && !(over && view === 'board'), rootRef);
  if (over && view === 'board') {
    return <button type="button" className="fc-back tc-theme" data-theme={theme} onClick={() => setView('winner')}><Crown size={20} aria-hidden="true" /> Final result</button>;
  }

  if (at === 0) return null;

  const row = kinds[at - 2] ?? null;
  const counted = kinds.slice(0, at - 1);
  const total = (id: string) => sum(counted, id);
  /** With points that are taken away, somebody can have had more on the way than at the end. */
  const most = Math.max(1, ...players.flatMap((p) => kinds.map((_, i) => sum(kinds.slice(0, i + 1), p.id))));
  const order = [...players].sort((a, b) => (over ? Number(winners.includes(b.id)) - Number(winners.includes(a.id)) : 0) || total(b.id) - total(a.id));
  const end = winnerText(players, kinds, winners, meId, reason);
  const all = over && view === 'points';
  return (
    <section
      ref={rootRef} className="fc-root tc-theme" data-theme={theme} data-over={over || undefined} role="dialog" aria-modal="true" aria-label="The final count" style={{ '--n': players.length } as React.CSSProperties}
      onClickCapture={(e) => { if (performance.now() - openedAt.current < JUST_OPENED_MS) { e.preventDefault(); e.stopPropagation(); } }}
    >
      <header key={at} role="status">
        {row?.image && <img src={row.image} alt="" />}
        {over && <Crown size={44} aria-hidden="true" />}
        <div>
          <h2>{over ? end.title : row ? row.label : at === 1 ? 'The final count' : 'And the winner is…'}</h2>
          <p>{over ? end.text : row ? row.note ?? '' : at === 1 ? 'Who has the most points?' : ''}</p>
        </div>
      </header>
      {all ? table ?? <AllPoints players={players} rows={kinds} winners={winners} meId={meId} /> : (
        <ol>
          {players.map((p) => {
            const now = row?.points[p.id] ?? 0;
            return (
              <li
                key={p.id} data-me={p.id === meId || undefined} data-won={(over && winners.includes(p.id)) || undefined}
                style={{ '--at': order.findIndex((o) => o.id === p.id), '--c': p.color ?? 'var(--hm-icon, #e2c57e)', '--part': Math.max(0, total(p.id)) / most } as React.CSSProperties}
              >
                <Face player={p} />
                <div><strong>{p.id === meId ? 'You' : p.name}</strong><i aria-hidden="true" /></div>
                {now !== 0 && <em key={at} data-less={now < 0 || undefined}>{now > 0 ? `+${now}` : `−${-now}`}</em>}
                <Climb to={total(p.id)} />
              </li>
            );
          })}
        </ol>
      )}
      {tv ? over && next : (
        <footer>
          {over && next}
          {over
            ? <div><button type="button" onClick={() => setView(all ? 'winner' : 'points')}>{all ? 'Back to the winner' : 'See all the points'}</button><button type="button" onClick={() => setView('board')}>Look at the board</button></div>
            : <button type="button" onClick={() => jump(last)}>Show the result now</button>}
        </footer>
      )}
    </section>
  );
};
