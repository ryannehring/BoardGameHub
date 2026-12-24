import React from 'react';
import { Bot, Check } from 'lucide-react';
import { FTK_ASSETS, SPACE_ICON } from './assets';
import { MAP_ACTION_INFO, ROLE_META } from './data';
import { getActiveActors, getPlayer, gunsFrom } from './engine';
import { animalOf, Bag, CourseBack, CourseCard, Guns, stopAt, Way, wins } from './pieces';
import { publicTags } from './Secrets';
import { COURSE } from './story';
import type { Claim } from './talk';
import type { FeedTheKrakenState, GamePhase, NavigationCard, StoryKind } from './types';

/* What the whole table knows about the crew. The TV, the phones and the desktop all use these. */

type Job = 'Captain' | 'Lieutenant' | 'Navigator';

export const jobOf = (s: FeedTheKrakenState, id: string): Job | null =>
  id === s.captainId ? 'Captain' : id === s.lieutenantId ? 'Lieutenant' : id === s.navigatorId ? 'Navigator' : null;

/** Whom the captain is thinking about, before it is official. */
export interface Considered { lieutenantId: string | null; navigatorId: string | null }

export const GESTURES = [
  ['👍', 'Thumbs up'], ['👎', 'Thumbs down'], ['😂', 'Laugh'], ['😱', 'Shock'], ['🤔', 'I doubt it'], ['🤫', 'Psst'],
] as const;

/** Faces from the phones, by player. They fade after a moment. */
export type Said = Readonly<Record<string, { face: string; id: number }>>;

export const CrewList: React.FC<{
  /** The table as told so far. */
  state: FeedTheKrakenState;
  meId: string | null;
  /** Nothing is playing, so it is fine to show who everyone is waiting for. */
  live: boolean;
  away: ReadonlySet<string>;
  said?: Said;
  /** It is over, and everybody may know who was who. */
  open?: boolean;
}> = ({ state, meId, live, away, said, open }) => {
  const waiting = new Set(live && !state.phase.startsWith('ritual_') ? getActiveActors(state) : []);
  const voting = live && state.phase === 'mutiny';
  return (
    <ol className="ftk-crew" data-n={state.players.length > 8 ? 'many' : undefined} aria-label="The crew">
      {state.players.map((p) => {
        const job = p.overboard || open ? null : jobOf(state, p.id);
        const notes = [...(open ? [ROLE_META[p.role].name] : []), ...publicTags(state, p.id).filter((t) => !open || t === 'Overboard'), ...(p.sub ? ['Is away'] : away.has(p.id) ? ['Phone is asleep'] : [])];
        return (
          <li key={p.id} data-captain={job === 'Captain' || undefined} data-out={p.overboard || undefined} data-turn={waiting.has(p.id) || undefined}>
            <i><span aria-hidden="true">{animalOf(p)}</span>{p.isAi && <Bot size="1em" role="img" aria-label={p.sub ? 'The computer plays for them' : 'Computer player'} />}</i>
            <span>
              <b>{p.id === meId ? 'You' : p.name}</b>
              {(job || notes.length > 0) && <small>{job && <em>{job}</em>} {notes.join(', ')}</small>}
            </span>
            {voting && !p.overboard && p.id !== state.captainId && (p.id in state.mutinyBids ? <Bag /> : <Bag open />)}
            {live && state.phase === 'role_briefing' && p.briefingConfirmed && <Check size="1.4em" aria-label="Ready" />}
            {!p.overboard && <Guns n={p.guns} />}
            {said?.[p.id] && <u key={said[p.id].id} className="ftk-said">{said[p.id].face}</u>}
          </li>
        );
      })}
    </ol>
  );
};

const STEPS = ['Crew', 'Vote', 'Steer', 'Sail'] as const;

function stepOf(phase: GamePhase, story: StoryKind | null): number {
  if (story === 'crossroads') return 0;
  if (story === 'mutiny' || story === 'tie_broken' || story === 'no_vote') return 1;
  if (story) return 3;
  if (phase === 'appoint_team' || phase === 'role_briefing') return 0;
  if (phase.startsWith('mutiny')) return 1;
  return ['nav_captain', 'nav_lieutenant', 'nav_navigator', 'emergency_navigator'].includes(phase) ? 2 : 3;
}

/** The three who steer this round, and how far the round has come. */
export const RoundCard: React.FC<{ state: FeedTheKrakenState; story: StoryKind | null; considered: Considered | null; meId?: string | null }> = ({
  state, story, considered, meId = null,
}) => {
  const at = stepOf(state.phase, story);
  const picking = !story && state.phase === 'appoint_team';
  const nav = state.pendingNav;
  const rows: { job: Job; image: string; id: string | null; maybe: boolean; note: string }[] = [
    {
      job: 'Captain', image: FTK_ASSETS.pieces.captain, id: state.captainId, maybe: false,
      note: picking ? 'is picking a crew' : state.phase === 'nav_captain' && !story ? 'chooses a card' : '',
    },
    {
      job: 'Lieutenant', image: FTK_ASSETS.pieces.lieutenant, id: state.lieutenantId ?? (picking ? considered?.lieutenantId ?? null : null), maybe: !state.lieutenantId,
      note: state.phase === 'nav_lieutenant' && !story ? 'chooses a card' : '',
    },
    {
      job: 'Navigator', image: FTK_ASSETS.pieces.navigator, id: state.navigatorId ?? (picking ? considered?.navigatorId ?? null : null), maybe: !state.navigatorId,
      note: state.phase === 'nav_navigator' && !story ? 'is at the wheel' : '',
    },
  ];
  return (
    <section className="ftk-round" aria-label="This round">
      <ol>{STEPS.map((s, i) => <li key={s} data-now={i === at || undefined} data-done={i < at || undefined}>{s}</li>)}</ol>
      <ul>
        {rows.map((r) => {
          const p = getPlayer(state, r.id);
          return (
            <li key={r.job} data-empty={!p || undefined} data-maybe={(p && r.maybe) || undefined} data-busy={Boolean(r.note) || undefined}>
              <img src={r.image} alt="" />
              <span>
                <b>{p ? <>{animalOf(p)} {p.id === meId ? 'You' : p.name}{p && r.maybe ? '?' : ''}</> : r.job}</b>
                <small>{p ? [r.job, r.note].filter(Boolean).join(' ') : nav ? 'not needed' : '…'}</small>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/** A ship's wheel. It turns while the navigator holds on to it. */
export const Wheel: React.FC<{ turning: boolean }> = ({ turning }) => (
  <svg className="ftk-wheel" viewBox="-60 -60 120 120" data-turning={turning || undefined} aria-hidden="true">
    <g>
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45})`}>
          <rect x="-3.6" y="-40" width="7.2" height="40" fill="#8a5527" stroke="#2f1a08" strokeWidth="1.5" />
          <path d="M-4.5-40c-2-8 1-15 4.5-18 3.5 3 6.500 10 4.500 18Z" fill="#c08a4a" stroke="#2f1a08" strokeWidth="1.5" />
        </g>
      ))}
      <circle r="33" fill="none" stroke="#2f1a08" strokeWidth="11" />
      <circle r="33" fill="none" stroke="#a86f36" strokeWidth="8" />
      <circle r="11" fill="#d9b067" stroke="#2f1a08" strokeWidth="2" />
      <circle r="4" fill="#5b3414" />
    </g>
  </svg>
);

/** Two secret cards go in, one comes out. Shows how far that has come, never what is inside. */
export const LogbookCard: React.FC<{ state: FeedTheKrakenState; turning: boolean }> = ({ state, turning }) => {
  const nav = state.pendingNav;
  if (!nav) return null;
  const steering = state.phase === 'nav_navigator';
  const slot = (who: string, full: boolean, busy: boolean) => (
    <figure data-full={full || undefined} data-busy={busy || undefined}>
      {full ? <CourseBack /> : <span>{busy ? '…' : ''}</span>}
      <figcaption>{steering ? 'Whose?' : who}</figcaption>
    </figure>
  );
  return (
    <section className="ftk-logbook" data-steering={steering || undefined} aria-label="The logbook">
      <h3>{steering ? 'One of these cards steers the ship' : 'Two secret cards go into the logbook'}</h3>
      <div>
        {slot('From the captain', Boolean(nav.captainChosen) || steering, state.phase === 'nav_captain')}
        {state.lieutenantId && slot('From the lieutenant', Boolean(nav.lieutenantChosen) || steering, state.phase === 'nav_lieutenant')}
        {steering && <Wheel turning={turning} />}
      </div>
      <BetsIn state={state} />
    </section>
  );
};

/** Who has bet on the next color. What on, nobody finds out before the card turns over. */
export const BetsIn: React.FC<{ state: FeedTheKrakenState }> = ({ state }) => {
  const by = (state.bets ?? []).filter((b) => b.round === state.round).map((b) => getPlayer(state, b.by)!);
  if (!by.length) return null;
  return <p className="ftk-betsin"><span>{by.length === 1 ? 'A bet on the color:' : `${by.length} bets on the color:`}</span> {by.map((p) => <i key={p.id} title={p.name}>{animalOf(p)}</i>)}</p>;
};

/** The card that steered this round, while its effect is still to come. */
export const CardInPlay: React.FC<{ card: NavigationCard }> = ({ card }) => (
  <section className="ftk-inplay"><CourseCard card={card} /></section>
);

/** Where each color leads from here. Sooner or later that is a harbor, and then it says who wins. */
export const NextStop: React.FC<{ state: FeedTheKrakenState; title?: string }> = ({ state, title = 'What the next card does' }) => (!stopAt(state, 'red') ? null : (
  <section className="ftk-next">
    <h3>{title}</h3>
    <ul>
      {(['red', 'yellow', 'blue'] as const).map((c) => {
        const stop = stopAt(state, c);
        return stop && (
          <li key={c} data-color={c} data-end={stop.winner ? '' : undefined}>
            <i><Way color={c} /></i>
            <span>
              <b>{COURSE[c].name}:</b> <strong>{stop.winner ? `${wins(stop.winner)}!` : MAP_ACTION_INFO[stop.action ?? 'none'].title}</strong>
              {!stop.winner && <small>{MAP_ACTION_INFO[stop.action ?? 'none'].tiny}</small>}
            </span>
            {stop.action && <img src={SPACE_ICON[stop.action]} alt="" />}
          </li>
        );
      })}
    </ul>
  </section>
));

/** Computer players answer for their cards, too. Not all of them tell the truth. */
export const Claims: React.FC<{ state: FeedTheKrakenState; claims: readonly Claim[] }> = ({ state, claims }) => (
  <section className="ftk-claims">
    <h3>True or not?</h3>
    <ul>{claims.map((c) => { const p = getPlayer(state, c.id)!; return <li key={c.id}><b>{animalOf(p)} {p.name}</b><span>“{c.text}”</span></li>; })}</ul>
  </section>
);

/** Round by round: every vote with all its guns, and the card in the end. This is what suspicions are made of. */
export const Rounds: React.FC<{ state: FeedTheKrakenState; meId: string | null }> = ({ state, meId }) => {
  const name = (id: string | null | undefined) => (id === meId ? 'You' : getPlayer(state, id)?.name ?? '…');
  const votes = state.votes ?? [];
  const rounds = [...new Set([...votes, ...state.playedNavHistory].map((x) => x.round))].sort((a, b) => b - a);
  if (!rounds.length) return <p className="ftk-voyage-empty">After every round you will see here who put in how many guns, and which card was played by whom.</p>;
  return (
    <ol className="ftk-voyage is-long" aria-label="Round by round">
      {rounds.map((round) => {
        const h = state.playedNavHistory.find((x) => x.round === round);
        return (
          <li key={round} data-color={h?.card.color}>
            <b>{round}</b>
            <div>
              {votes.filter((v) => v.round === round).map((v, i) => {
                const from = gunsFrom(Object.entries(v.guns).map(([id, guns]) => ({ name: name(id), guns })));
                const total = Object.values(v.guns).reduce((n, g) => n + g, 0);
                return (
                  <p key={i} data-won={v.won || undefined}>
                    <img src={FTK_ASSETS.pieces.gun} alt="" />
                    <span>{total === 0 ? 'Nobody put in a gun' : <>{from}<small>{v.won ? `Mutiny against ${v.captainId === meId ? 'you' : name(v.captainId)}!` : 'Not enough for a mutiny'}</small></>}</span>
                  </p>
                );
              })}
              {h && (
                <dl>
                  <div><dt><img src={FTK_ASSETS.pieces.captain} alt="Captain" /></dt><dd>{name(h.captainId)}</dd></div>
                  {h.lieutenantId && <div><dt><img src={FTK_ASSETS.pieces.lieutenant} alt="Lieutenant" /></dt><dd>{name(h.lieutenantId)}</dd></div>}
                  <div><dt><img src={FTK_ASSETS.pieces.navigator} alt="Navigator" /></dt><dd>{name(h.navigatorId)}</dd></div>
                </dl>
              )}
            </div>
            {h && <strong>{COURSE[h.card.color].name} <Way color={h.card.color} /></strong>}
          </li>
        );
      })}
    </ol>
  );
};

/** One box per card, for the edge of the TV and the desk. */
export const Voyage: React.FC<{ state: FeedTheKrakenState; meId?: string | null; /** Only the latest ones, or they get too small to read. */ last?: number }> = ({ state, meId = null, last }) => {
  const cards = last ? state.playedNavHistory.slice(-last) : state.playedNavHistory;
  const name = (id: string | null | undefined) => (id === meId ? 'You' : getPlayer(state, id)?.name ?? '…');
  if (!cards.length) return <p className="ftk-voyage-empty">After every round you will see here which card was played, and by whom.</p>;
  return (
    <ol className="ftk-voyage" aria-label="Cards played so far" style={{ '--n': cards.length } as React.CSSProperties}>
      {cards.map((h) => (
        <li key={h.round} data-color={h.card.color}>
          <b>{h.round}</b>
          <span>
            <span><strong>{COURSE[h.card.color].name}</strong> <img src={FTK_ASSETS.pieces.navigator} alt="Navigator" />{name(h.navigatorId)}</span>
            <small>
              <span><img src={FTK_ASSETS.pieces.captain} alt="Captain" />{name(h.captainId)}</span>
              {h.lieutenantId && <span><img src={FTK_ASSETS.pieces.lieutenant} alt="Lieutenant" />{name(h.lieutenantId)}</span>}
            </small>
          </span>
        </li>
      ))}
    </ol>
  );
};
