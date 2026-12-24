import React, { useMemo } from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { fit } from '../../hub/words';
import { FTK_ASSETS } from './assets';
import { FACTION_META, getMutinyThreshold, ROLE_META } from './data';
import { getPlayer } from './engine';
import { animalOf, Bag, CourseBack, CourseCard, Mate, Tentacle, Way, wins, Unseen } from './pieces';
import { ROLE_ART, TEAM_ART } from './Secrets';
import { bagOrder, captionOf, COURSE, listNames, NOT_A, totalGuns, winReason, type Story } from './story';
import type { FeedTheKrakenState, NavColor, PlayerState, StoryEvent } from './types';


// ---- Mutiny ----

interface BagRow { player: PlayerState; closed: boolean; guns: number | null; top?: boolean; captain?: boolean }

/** Everyone's bag, and how many guns it takes. The same table while people vote and while the bags open. */
export const BagTable: React.FC<{ rows: BagRow[]; total: number | null; need: number; meId: string | null }> = ({ rows, total, need, meId }) => (
  <div className="ftk-bags" data-n={rows.length > 6 ? 'many' : undefined} data-crowd={rows.length > 8 || undefined} style={{ '--cols': rows.length > 8 ? 5 : rows.length > 6 ? 4 : 3 } as React.CSSProperties}>
    <ul>
      {rows.map((r) => (
        <li key={r.player.id} data-closed={r.closed || undefined} data-guns={r.guns ?? undefined} data-top={r.top || undefined}>
          <span>
            <Bag open={!r.closed || r.guns !== null} empty={r.guns === 0} />
            {r.guns !== null && r.guns > 0 && <i data-n={Math.min(5, r.guns)}>{Array.from({ length: Math.min(5, r.guns) }, (_, i) => <img key={i} src={FTK_ASSETS.pieces.gun} alt="" style={{ animationDelay: `${i * 0.12}s` }} />)}</i>}
            <u aria-hidden="true">{animalOf(r.player)}</u>
            {r.captain && <img className="ftk-bags-cap" src={FTK_ASSETS.pieces.captain} alt="" />}
          </span>
          <b style={fit(r.player.id === meId ? 'You' : r.player.name)}>{r.player.id === meId ? 'You' : r.player.name}</b>
          <em>{r.guns !== null ? r.guns : r.closed ? 'closed' : '…'}</em>
        </li>
      ))}
    </ul>
    <div className="ftk-need" data-full={(total ?? 0) >= need || undefined}>
      {Array.from({ length: Math.max(need, total ?? 0) }, (_, i) => <img key={i} src={FTK_ASSETS.pieces.gun} alt="" data-in={i < (total ?? 0) || undefined} data-extra={i >= need || undefined} />)}
      <b>{total === null ? `${need} guns and the captain is out` : `${total === 1 ? '1 gun' : `${total} guns`}, ${need} needed`}</b>
    </div>
  </div>
);

export const VotingBags: React.FC<{ state: FeedTheKrakenState; meId: string | null }> = ({ state, meId }) => (
  <BagTable
    meId={meId} total={null} need={getMutinyThreshold(state.players.length)}
    rows={state.players.filter((p) => !p.overboard && p.id !== state.captainId).map((player) => ({ player, closed: player.id in state.mutinyBids, guns: null }))}
  />
);

const Mutiny: React.FC<{ e: Extract<StoryEvent, { kind: 'mutiny' }>; step: string; state: FeedTheKrakenState; meId: string | null }> = ({ e, step, state, meId }) => {
  const order = bagOrder(e.bids);
  const open = step === 'closed' ? 0 : step.startsWith('bag-') ? Number(step.slice(4)) + 1 : order.length;
  const seen = order.slice(0, open);
  const rows = e.bids.map((b) => ({
    player: getPlayer(state, b.playerId)!, closed: true, guns: seen.includes(b) ? b.guns : null,
    top: step === 'verdict' && (b.playerId === e.newCaptainId || e.tied.includes(b.playerId)),
    captain: step === 'verdict' && b.playerId === e.newCaptainId,
  }));
  return <BagTable rows={rows} total={totalGuns(seen)} need={e.threshold} meId={meId} />;
};

// ---- Over the rail ----

const Wave: React.FC<{ y: number; fill: string; speed: number }> = ({ y, fill, speed }) => (
  <path
    className="ftk-wave" style={{ animationDuration: `${speed}s` }} fill={fill}
    d={`M-200 ${y}${Array.from({ length: 14 }, (_, i) => `q50 ${i % 2 ? 22 : -22} 100 0`).join('')}V460H-200Z`}
  />
);

/** Night, a plank, and something in the water. */
const Plank: React.FC<{ who: PlayerState; step: string; kraken: boolean; leader: boolean }> = ({ who, step, kraken, leader }) => (
  <div className="ftk-plank" data-step={step} data-kraken={kraken || undefined} data-leader={(leader && step === 'truth') || undefined}>
    <svg viewBox="0 0 1000 440" aria-hidden="true">
      <defs>
        <linearGradient id="ftkNight" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#071326" /><stop offset=".6" stopColor="#17405a" /><stop offset="1" stopColor="#0d2a3a" /></linearGradient>
        <radialGradient id="ftkMoon"><stop offset="0" stopColor="#fdf3d0" /><stop offset=".45" stopColor="#f2dfa3" /><stop offset=".5" stopColor="#f2dfa344" /><stop offset="1" stopColor="#f2dfa300" /></radialGradient>
        <radialGradient id="ftkEye"><stop offset="0" stopColor="#fff3a8" /><stop offset=".5" stopColor="#f6b61e" /><stop offset="1" stopColor="#8a3b05" /></radialGradient>
      </defs>
      <rect width="1000" height="440" fill="url(#ftkNight)" />
      {[[60, 40], [170, 24], [330, 60], [450, 30], [560, 82], [640, 28], [900, 60], [960, 130], [480, 120], [700, 130]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2" fill="#dbe9ff" opacity=".7" />)}
      <circle cx="815" cy="92" r="96" fill="url(#ftkMoon)" />
      <g className="ftk-eye">
        <ellipse cx="650" cy="236" rx="92" ry="54" fill="#071a1d" />
        <ellipse cx="650" cy="236" rx="76" ry="40" fill="url(#ftkEye)" />
        <ellipse cx="650" cy="236" rx="11" ry="36" fill="#120801" />
      </g>
      <Wave y={278} fill="#174a5e" speed={9} />
      <g className="ftk-arms">
        <Tentacle kind={0} x={520} y={400} scale={0.92} />
        <Tentacle kind={1} x={905} y={410} scale={1} />
        <Tentacle kind={3} x={770} y={400} scale={0.8} />
        <Tentacle kind={2} x={610} y={420} scale={0.72} />
      </g>
      <Wave y={318} fill="#0f3a4d" speed={6.5} />
      <g>
        <path d="M-10 118L252 150C250 230 226 300 196 372L-10 380Z" fill="#4a2c14" />
        <path d="M-10 118L252 150l-1 22L-10 142Z" fill="#7b4d25" />
        <path d="M-10 190L246 206M-10 240L236 250M-10 290L222 294" stroke="#2d1908" strokeWidth="4" />
        <circle cx="70" cy="222" r="15" fill="#1a0d04" stroke="#a4713b" strokeWidth="5" /><circle cx="158" cy="226" r="15" fill="#1a0d04" stroke="#a4713b" strokeWidth="5" />
        <path d="M196 146L470 158l-1 13L196 160Z" fill="#a87440" stroke="#3a210c" strokeWidth="2" />
      </g>
      <Wave y={356} fill="#0a2937" speed={5} />
      <g className="ftk-splash">
        {[-70, -44, -20, 0, 22, 46, 72].map((dx, i) => <circle key={dx} cx={545 + dx} cy={352} r={9 - Math.abs(dx) / 16} fill="#cfeaf5" style={{ '--dx': `${dx * 0.8}px`, '--dy': `${-150 + Math.abs(dx)}px`, animationDelay: `${0.72 + i * 0.02}s` } as React.CSSProperties} />)}
      </g>
    </svg>
    <span className="ftk-walker"><i aria-hidden="true">{animalOf(who)}</i></span>
  </div>
);

// ---- The rest ----

const Token: React.FC<{ player: PlayerState | undefined; meId: string | null; mark?: string; note?: string }> = ({ player, meId, mark, note }) => (
  <figure className="ftk-token">
    <i aria-hidden="true">{player ? animalOf(player) : '?'}</i>
    {mark && <em aria-hidden="true">{mark}</em>}
    <figcaption><b>{player ? (player.id === meId ? 'You' : player.name) : '…'}</b>{note && <small>{note}</small>}</figcaption>
  </figure>
);

function picture(e: StoryEvent, step: string, state: FeedTheKrakenState, meId: string | null): React.ReactNode {
  const p = (id: string) => getPlayer(state, id)!;
  switch (e.kind) {
    case 'mutiny': return <Mutiny e={e} step={step} state={state} meId={meId} />;
    case 'fed': return <Plank who={p(e.playerId)} step={step} kraken leader={e.wasLeader} />;
    case 'overboard': return <Plank who={p(e.playerId)} step={step} kraken={false} leader={false} />;
    case 'captain_drunk':
      return (
        <div className="ftk-handover" data-step={step}>
          <Token player={p(e.fromId)} meId={meId} mark="🥴" note="Too much rum" />
          <img className="ftk-book" src={FTK_ASSETS.pieces.captain} alt="" />
          <Token player={step === 'pass' ? p(e.toId) : undefined} meId={meId} note={step === 'pass' ? 'New captain' : 'Who is next?'} />
        </div>
      );
    case 'cabin_searched':
      return (
        <div className="ftk-cabin" data-step={step}>
          <Token player={p(e.captainId)} meId={meId} note="Captain" />
          <div className="ftk-door"><span><img src={ROLE_ART.cultist} alt="" /><b>?</b></span><i /><img src={FTK_ASSETS.pieces.cabinSearch} alt="" /></div>
          <Token player={p(e.playerId)} meId={meId} />
        </div>
      );
    case 'flogged':
      return (
        <div className="ftk-flog" data-step={step}>
          <Token player={p(e.playerId)} meId={meId} />
          <img className="ftk-whip" src={FTK_ASSETS.pieces.flogging} alt="" />
          {[0, 1].map((i) => (i === (e.at ?? 0)
            ? <div key={i} className="ftk-flip"><span className="is-front"><img src={TEAM_ART[e.notFaction]} alt="" /><b>{NOT_A[e.notFaction]}</b></span><span className="is-back"><Unseen /></span></div>
            : <Unseen key={i} />))}
        </div>
      );
    case 'tongue_cut':
      return (
        <div className="ftk-tongue" data-step={step}>
          <Token player={p(e.playerId)} meId={meId} mark={step === 'mute' ? '🤐' : undefined} />
          <span className="ftk-blah">{step === 'mute' ? 'Mmmpf!' : 'Blah blah blah blah blah!'}</span>
        </div>
      );
    case 'ritual_begins':
    case 'ritual_done':
      return (
        <div className="ftk-ritual" data-step={step}>
          <img src={FTK_ASSETS.cards.ritual} alt="" />
          {step === 'wake' && e.kind === 'ritual_done' && (e.gifts
            ? <div className="ftk-gifts">{Object.entries(e.gifts).map(([id, n]) => <div key={id}><Token player={p(id)} meId={meId} /><b>+{n} <img src={FTK_ASSETS.pieces.gun} alt="" /></b></div>)}</div>
            : <span><img src={e.ritual === 'conversion' ? FTK_ASSETS.cards.cultist : FTK_ASSETS.pieces.cabinSearch} alt="" /></span>
          )}
        </div>
      );
    case 'crossroads':
      return (
        <div className="ftk-cross">
          {(['red', 'yellow', 'blue'] as const).map((c) => {
            const winner = e.ends[c];
            return (
              <figure key={c} data-color={c} data-end={winner ? '' : undefined}>
                <b>{COURSE[c].name} <Way color={c} /></b>
                {winner ? <img src={TEAM_ART[winner]} alt="" /> : <span aria-hidden="true">⛵</span>}
                <figcaption>{winner ? `${wins(winner)}!` : 'Sails on'}</figcaption>
              </figure>
            );
          })}
        </div>
      );
    default: return null;
  }
}

export const SCENE_NAME: Record<StoryEvent['kind'], string> = {
  mutiny: 'Mutiny', fed: 'Feed the Kraken', overboard: 'Overboard', captain_drunk: 'Drunk captain', cabin_searched: 'Cabin search',
  flogged: 'Flogging', tongue_cut: 'Silence', no_vote: 'Mutiny', crossroads: 'Look ahead', ritual_begins: 'Cult ritual', ritual_done: 'Cult ritual', ritual_fizzles: 'Cult ritual',
  course: 'Sailing', tie_broken: 'Mutiny', gun_change: 'The card', mermaid: 'Mermaid', telescope: 'Telescope', victory: 'The end',
};
const SCENE_COLOR: Partial<Record<StoryEvent['kind'], string>> = { mutiny: '#f3a13c', fed: '#3fb6a8', overboard: '#5cb3e6', ritual_begins: '#e9b92c', ritual_done: '#e9b92c' };

interface StageProps { story: Story; state: FeedTheKrakenState; meId: string | null; phones: boolean }

/** The big moments. They run by themselves, at the same pace on every screen. */
export const StoryScene: React.FC<StageProps & { peekBoard: boolean; onTogglePeek: () => void; onDisableCutscenes: () => void }> = ({
  story, state, meId, phones, ...controls
}) => {
  const e = story.event!;
  const words = captionOf(e, story.step, state, meId, phones);
  return (
    <CombatCutsceneModal
      {...controls}
      className="ftk-cinema"
      stay
      kicker={`Round ${e.round} · ${SCENE_NAME[e.kind]}`}
      title={words.title}
      subtitle={words.text ?? '\u00a0'}
      accentColor={SCENE_COLOR[e.kind] ?? '#f4d38c'}
      continueLabel="Skip"
      onClose={story.skip}
    >
      <div className="ftk-stage">{picture(e, story.step, state, meId)}</div>
    </CombatCutsceneModal>
  );
};

type Course = Extract<StoryEvent, { kind: 'course' }>;

/** Who had bet on what. As soon as the card is open, the right color lights up. */
const Bets: React.FC<{ e: Course; state: FeedTheKrakenState; meId: string | null; open: boolean }> = ({ e, state, meId, open }) => {
  const bets = Object.entries(e.bets ?? {});
  if (!bets.length) return null;
  return (
    <ul className="ftk-bets" data-open={open || undefined} aria-label="Bets on the color">
      {(['red', 'yellow', 'blue'] as NavColor[]).map((c) => {
        const by = bets.filter(([, color]) => color === c).map(([id]) => getPlayer(state, id)!);
        return (
          <li key={c} data-color={c} data-hit={(open && c === e.card.color) || undefined}>
            <b><Way color={c} /> {COURSE[c].name}</b>
            <span>{by.map((p) => <i key={p.id} data-me={p.id === meId || undefined} title={p.name}>{animalOf(p)}</i>)}</span>
          </li>
        );
      })}
    </ul>
  );
};

/** The same scene on a phone, for whoever can't see the TV. Only the picture: the bar at the top has the words. */
export const PhoneScene: React.FC<StageProps> = ({ story, state, meId }) => {
  const e = story.event!;
  if (e.kind === 'course') {
    const closed = story.step === 'dealt' || story.step === 'turn';
    return (
      <section className="ftk-phonescene" data-kind={e.kind}>
        <div className="ftk-stage">{closed ? <CourseBack /> : <CourseCard card={e.card} state={story.before} played />}</div>
        <Bets e={e} state={state} meId={meId} open={!closed} />
      </section>
    );
  }
  return (
    <section className="ftk-phonescene" data-kind={e.kind}>
      <div className="ftk-stage">{picture(e, story.step, state, meId)}</div>
    </section>
  );
};

/** The card that steers the ship: it turns over in the middle of the chart, then makes room for the ship. */
export const CourseReveal: React.FC<{ e: Course; step: string; /** The table before the ship moves. */ state: FeedTheKrakenState; meId: string | null }> = ({ e, step, state, meId }) => (
  <div className="ftk-reveal" data-step={step} data-color={e.card.color}>
    <div className="ftk-flip"><span className="is-front"><CourseCard card={e.card} state={state} played /></span><span className="is-back"><CourseBack /></span></div>
    <Bets e={e} state={state} meId={meId} open={step !== 'dealt' && step !== 'turn'} />
  </div>
);

export const StoryCaption: React.FC<StageProps> = ({ story, state, meId, phones }) => {
  const words = captionOf(story.event!, story.step, state, meId, phones);
  return <div className="ftk-caption" key={`${story.event!.id}-${words.title}`} role="status"><b>{words.title}</b>{words.text && <span>{words.text}</span>}</div>;
};

/** Everybody taps at the same time, so this gives nobody away. It says how many are done, but never who. */
export const RitualVeil: React.FC<{ taps: { done: number; of: number } }> = ({ taps: { done, of } }) => (
  <div className="ftk-veil">
    <img src={FTK_ASSETS.cards.ritual} alt="" />
    <b>Everyone: tap a name on your phone</b>
    <span>No peeking at your neighbors!</span>
    {of > 1 && <p><i aria-hidden="true">{Array.from({ length: of }, (_, i) => <s key={i} data-done={i < done || undefined} />)}</i> {done === of ? 'Everybody has tapped' : `${done} of ${of} have tapped`}</p>}
  </div>
);

/** Flogging, while everybody waits: three cards on the table, then two. */
export const AtTheMast: React.FC<{ state: FeedTheKrakenState; meId: string | null }> = ({ state, meId }) => (
  <div className="ftk-mast" data-left={state.phase === 'map_flogging_turn' ? 2 : 3}>
    <Token player={getPlayer(state, state.pendingActorId)} meId={meId} />
    <Unseen /><Unseen /><Unseen />
  </div>
);

// ---- The end ----

interface Best { names: string[]; right: number }

function bestOf(state: FeedTheKrakenState, rightOf: (p: PlayerState) => number): Best | null {
  const scores = state.players.map((p) => ({ name: p.name, right: rightOf(p) }));
  const right = Math.max(0, ...scores.map((s) => s.right));
  return right > 0 ? { names: scores.filter((s) => s.right === right).map((s) => s.name), right } : null;
}

/** Who smelled the cult leader? Only counts players who were not in the cult themselves. */
export function bestGuesser(state: FeedTheKrakenState): Best | null {
  const leader = state.players.find((p) => p.initialRole === 'cult_leader');
  return bestOf(state, (p) => (p.faction === 'cult' ? 0 : (state.guesses ?? []).filter((g) => g.by === p.id && g.who === leader?.id).length));
}

/** Who saw the most colors coming? */
export function bestLookout(state: FeedTheKrakenState): Best | null {
  const played = new Map(state.playedNavHistory.map((h) => [h.round, h.card.color]));
  return bestOf(state, (p) => (state.bets ?? []).filter((b) => b.by === p.id && played.get(b.round) === b.color).length);
}

export const FinalBoard: React.FC<{ story: Story; state: FeedTheKrakenState; meId: string | null; children?: React.ReactNode }> = ({ story, state, meId, children }) => {
  const step = story.busy ? story.step : 'done';
  const winner = state.winnerFaction!;
  const shown = step === 'hush' || step === 'winner' ? 0 : step.startsWith('role-') ? Number(step.slice(5)) + 1 : state.players.length;
  // Winners last: the closer to the end, the more there is to find out.
  const order = useMemo(() => [...state.players].sort((a, b) => Number(a.faction === winner) - Number(b.faction === winner)), [state.players, winner]);
  const [nose, lookout] = [bestGuesser(state), bestLookout(state)];
  const team = FACTION_META[winner];
  return (
    <section className="ftk-final" data-step={step} style={{ '--team': team.color } as React.CSSProperties} aria-label="The end">
      <header>
        <div className="ftk-flip"><span className="is-front"><img src={TEAM_ART[winner]} alt="" /></span><span className="is-back">?</span></div>
        <div aria-live="polite">
          {step === 'hush' ? <><h2>The voyage is over</h2><p>Who was who?</p></> : (
            <>
              <h2>{team.team} win{winner === 'cult' ? 's' : ''}!</h2>
              <p>{winReason(state, winner)}</p>
            </>
          )}
        </div>
      </header>
      <ul data-n={state.players.length > 8 ? 'many' : undefined}>
        {order.map((p, i) => {
          const open = i < shown;
          const notes = [p.role !== p.initialRole && `Was a ${ROLE_META[p.initialRole].name.toLowerCase()} at first`, p.overboard && 'Overboard'].filter(Boolean).join(' · ');
          return (
            <li key={p.id} data-open={open || undefined} data-won={(open && p.faction === winner) || undefined} style={{ '--team': FACTION_META[p.faction].color } as React.CSSProperties}>
              <Mate player={p} name={<>{p.id === meId ? 'You' : p.name}{open && notes && <small>{notes}</small>}</>} />
              <strong>{open ? ROLE_META[p.role].name : '…'}</strong>
            </li>
          );
        })}
      </ul>
      {(nose || lookout) && (
        <div className="ftk-nose" data-soon={step !== 'done' || undefined}>
          {nose && <p>Best nose: <b>{listNames(nose.names)}</b> pointed at the real cult leader in {nose.right === 1 ? 'a ritual' : `${nose.right} rituals`}.</p>}
          {lookout && <p>Best lookout: <b>{listNames(lookout.names)}</b> saw {lookout.right === 1 ? 'one color' : `${lookout.right} colors`} coming.</p>}
        </div>
      )}
      {children && <footer data-soon={step !== 'done' || undefined}>{children}</footer>}
    </section>
  );
};
