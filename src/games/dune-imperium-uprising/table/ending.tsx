import React from 'react';
import { FinalCount, type CountPlayer, type CountRow } from '../../../hub/finalCount';
import { leaderImg } from '../std/assets';
import type { PointKind, Points, Team } from '../six/types';
import { TEAM_NAMES, colorOf, nameOf, type AnyPlayer, type AnyState, type Seat } from './facts';

const KINDS: { kind: PointKind; label: string; note: string }[] = [
  { kind: 'before', label: 'Points so far', note: 'What everybody had before the points were listed' },
  { kind: 'start', label: 'At the start', note: 'Given to everybody' },
  { kind: 'influence', label: 'Friends', note: 'Two steps up with a Faction' },
  { kind: 'alliance', label: 'Alliances', note: 'The highest with a Faction, from the fourth step on' },
  { kind: 'spice', label: 'The Spice Must Flow', note: 'The most expensive card on the market' },
  { kind: 'card', label: 'Other cards', note: 'Points from cards and contracts' },
  { kind: 'pair', label: 'Pairs', note: 'Two cards with the same picture' },
  { kind: 'fight', label: 'Prizes', note: 'Points won in fights' },
];
/** A match from before the points were listed only knows the sum. */
const pointsOf = (p: AnyPlayer): Points => p.points ?? { before: p.vp };

const rowsFor = (groups: { id: string; players: AnyPlayer[] }[]): CountRow[] => KINDS.map(({ kind, label, note }) => ({
  label, note, points: Object.fromEntries(groups.map((g) => [g.id, g.players.reduce((n, p) => n + (pointsOf(p)[kind] ?? 0), 0)])),
}));

const tieText = (by: string): string | undefined =>
  by === 'points' ? undefined : by === 'nothing' ? 'A tie in everything' : `A tie on points, so ${by} ${/^troops/.test(by) ? 'decide' : 'decides'}`;

const TEAMS: { team: Team; seats: Seat[] }[] = [{ team: 'muaddib', seats: [0, 2, 4] }, { team: 'shaddam', seats: [3, 5, 1] }];

/** The points kind by kind, and then the winner. In the game of two teams a team counts together. */
export const Ending: React.FC<{ s: AnyState; me: Seat | null; next: React.ReactNode }> = ({ s, me, next }) => {
  if (s.mode === 'six') {
    const { winners, decidedBy } = s.final!;
    const mine = me == null ? null : s.players[me]!.team;
    const players: CountPlayer[] = TEAMS.map(({ team, seats }) => ({ id: team, name: team === mine ? 'your team' : TEAM_NAMES[team], color: colorOf('six', seats[0]!), image: leaderImg(team) }));
    return (
      <FinalCount
        match={s.seed} players={players} rows={rowsFor(TEAMS.map(({ team, seats }) => ({ id: team, players: seats.map((x) => s.players[x]!) })))} winners={winners}
        reason={tieText(decidedBy)} theme="industrial" next={next}
        table={(
          <div className="dsx-team-points">
            {TEAMS.map(({ team, seats }) => (
              <section key={team} style={{ ['--seat' as string]: colorOf('six', seats[0]!) }}>
                <h3>{TEAM_NAMES[team]}<b>{seats.reduce((n, x) => n + s.players[x]!.vp, 0)}</b></h3>
                <dl>{seats.map((x) => {
                  const points = pointsOf(s.players[x]!);
                  return <React.Fragment key={x}><dt>{x === me ? 'You' : nameOf(s, x)}<b>{s.players[x]!.vp}</b></dt><dd>{KINDS.filter((k) => points[k.kind]).map((k) => `${k.label} ${points[k.kind]}`.replace(/ /g, '\u00a0')).join(' · ')}</dd></React.Fragment>;
                })}</dl>
              </section>
            ))}
          </div>
        )}
      />
    );
  }
  const { winners, decidedBy } = s.final!;
  return (
    <FinalCount
      match={s.seed} players={s.players.map((p) => ({ id: `s${p.seat}`, name: p.name, color: colorOf('std', p.seat), image: leaderImg(p.leader, p.reverendMother) }))}
      rows={rowsFor(s.players.map((p) => ({ id: `s${p.seat}`, players: [p] })))} winners={winners.map((x) => `s${x}`)}
      reason={tieText(decidedBy)} meId={me == null ? null : `s${me}`} theme="industrial" next={next}
    />
  );
};
