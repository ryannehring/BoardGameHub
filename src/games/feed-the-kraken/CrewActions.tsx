import React, { useEffect, useState } from 'react';
import { Check, LifeBuoy, X } from 'lucide-react';
import { buzz, CoachTip, type FirstTimeTips } from '../../hub/partyCoach';
import { HoldButton, HoldToSee } from '../../hub/partyHold';
import { fit } from '../../hub/words';
import { FTK_ASSETS } from './assets';
import { FACTION_META, ROLE_META } from './data';
import {
  appointEmergencyNavigator, appointNavigationTeam, canUseCharacterAbility, captainPickNavCard, confirmRoleBriefing, decideTelescopeCard,
  betOf, betOnCourse, eliminateMutinyTieContender, getActiveActors, getAlivePlayers, getEligibleConversionTargets, getEligibleOfficers,
  getPlayer, getSearchedCrew, guessLeader, lieutenantPickNavCard, mayBet, mayJump, navigatorJumpOverboard, navigatorPlayNavCard, resolveCabinSearch, resolveFeedTheKraken,
  putTeamCardAway, resolveMermaidTarget, resolveOffWithTongue, resolveRitualConversion, resolveRitualCultSearch,
  resolveRitualGunsStash, selectFloggingTarget, selectTelescopeTarget, submitMutinyBid, turnFloggingCard, useCharacterAbility,
} from './engine';
import { Wheel } from './CrewBoard';
import { animalOf, Bag, CourseCard, Guns, stopAt, Unseen, Way, wins } from './pieces';
import { CharacterCard, COVER, OnBoard, publicTags, RESTS, RoleCard, TEAM_ART } from './Secrets';
import { COURSE, guns, listNames } from './story';
import type { Faction, FeedTheKrakenState, NavigationCard, PlayerState } from './types';

/*
 * What a player can do. A phone lies on a sofa between two neighbors, so nothing here may look different
 * from team to team: whatever does is behind a button that has to be held down.
 */

/** `together`: others may have moved in the meantime, and this move still stands. */
export type Move = (
  update: (s: FeedTheKrakenState) => FeedTheKrakenState,
  together?: (before: FeedTheKrakenState, now: FeedTheKrakenState) => boolean,
  /** Nobody has tapped it. */
  quiet?: boolean
) => void;

interface CrewActionsProps {
  state: FeedTheKrakenState;
  me: PlayerState;
  /** Everyone has their own phone and others sit close by, so secrets stay covered. */
  phones: boolean;
  /** A TV shows the others what this player is thinking about. */
  tv?: boolean;
  /** The ritual is over, but nobody may notice yet. */
  ended?: boolean;
  /** How many people have had their tap in the ritual. */
  taps: { done: number; of: number };
  tips: FirstTimeTips;
  onMove: Move;
  /** Tells the TV whom the captain is thinking about. */
  onConsider?: (lieutenantId: string | null, navigatorId: string | null) => void;
  onWheel?: (held: boolean) => void;
}

const NameButton: React.FC<{
  state: FeedTheKrakenState; player: PlayerState; meId: string; on?: boolean; off?: string | null; note?: React.ReactNode; onTap: () => void;
}> = ({ state, player, meId, on, off, note, onTap }) => (
  <button type="button" className="ftk-name" aria-pressed={Boolean(on)} disabled={Boolean(off)} onClick={onTap}>
    <i aria-hidden="true">{animalOf(player)}</i>
    <b style={fit(player.id === meId ? 'Yourself' : player.name)}>{player.id === meId ? 'Yourself' : player.name}</b>
    <small>{off ?? note ?? <><Guns n={player.guns} /> {publicTags(state, player.id).filter((t) => t !== RESTS).join(', ')}</>}</small>
  </button>
);

/** Tap a name, then confirm. One tap alone never does anything that can't be undone. */
const PickName: React.FC<{
  state: FeedTheKrakenState; meId: string; people: PlayerState[]; off?: (p: PlayerState) => string | null;
  confirm: (p: PlayerState) => string; tone?: string; onPick: (id: string) => void;
}> = ({ state, meId, people, off, confirm, tone, onPick }) => {
  const [id, setId] = useState<string | null>(null);
  const picked = people.find((p) => p.id === id);
  return (
    <>
      <div className="ftk-names">
        {people.map((p) => <NameButton key={p.id} state={state} player={p} meId={meId} on={p.id === id} off={off?.(p)} onTap={() => setId(p.id)} />)}
      </div>
      <button type="button" className="ftk-go" data-tone={tone} disabled={!picked} onClick={() => picked && onPick(picked.id)}>
        {picked ? confirm(picked) : 'Tap a name first'}
      </button>
    </>
  );
};

const JOBS = [
  { key: 'lt', name: 'Lieutenant', does: 'chooses a card, like you', image: FTK_ASSETS.pieces.lieutenant },
  { key: 'nav', name: 'Navigator', does: 'plays the final card', image: FTK_ASSETS.pieces.navigator },
] as const;

const PickTeam: React.FC<{ state: FeedTheKrakenState; me: PlayerState; tv?: boolean; onMove: Move; onConsider?: CrewActionsProps['onConsider'] }> = ({ state, me, tv, onMove, onConsider }) => {
  const [team, setTeam] = useState<{ lt: string | null; nav: string | null }>({ lt: null, nav: null });
  const change = (next: typeof team) => {
    setTeam(next);
    onConsider?.(next.lt, next.nav);
  };
  const alive = getAlivePlayers(state);
  if (alive.length <= 2) {
    return <button type="button" className="ftk-go" onClick={() => onMove((s) => appointNavigationTeam(s, null, getEligibleOfficers(s)[0]?.id ?? me.id))}>Draw the cards</button>;
  }
  const tap = (id: string) => {
    if (team.lt === id) change({ ...team, lt: null });
    else if (team.nav === id) change({ ...team, nav: null });
    else if (!team.lt) change({ ...team, lt: id });
    else change({ ...team, nav: id });
  };
  const nameOf = (id: string | null) => getPlayer(state, id)?.name;
  const others = alive.filter((p) => p.id !== me.id);
  return (
    <>
      <div className="ftk-jobs">
        {JOBS.map((job) => {
          const id = team[job.key];
          const next = job.key === 'lt' ? !team.lt : Boolean(team.lt) && !team.nav;
          const title = (id && nameOf(id)) || job.name;
          return (
            <div key={job.key} className="ftk-job" data-next={next || undefined} data-full={Boolean(id) || undefined}>
              <img src={job.image} alt="" />
              <span><b style={fit(title)}>{title}</b><small>{id ? job.name : job.does}</small></span>
              {id && <button type="button" onClick={() => change({ ...team, [job.key]: null })} aria-label={`Take ${nameOf(id)} off the crew`}><X size={18} /></button>}
            </div>
          );
        })}
      </div>
      <div className="ftk-names">
        {others.map((p) => (
          <NameButton
            key={p.id} state={state} player={p} meId={me.id} on={team.lt === p.id || team.nav === p.id} off={p.offDuty ? 'Has to rest' : null}
            note={team.lt === p.id ? 'Lieutenant' : team.nav === p.id ? 'Navigator' : undefined} onTap={() => tap(p.id)}
          />
        ))}
      </div>
      {(tv || others.some((p) => p.offDuty)) && (
        <p className="ftk-fine">
          {others.some((p) => p.offDuty) && 'Whoever steered last round has to rest. '}
          {tv && 'The TV shows everybody whom you tap.'}
        </p>
      )}
      <button type="button" className="ftk-go" disabled={!team.lt || !team.nav} onClick={() => onMove((s) => appointNavigationTeam(s, team.lt, team.nav!))}>
        {!team.lt ? 'Tap your lieutenant' : !team.nav ? 'Now tap your navigator' : 'Set sail with this crew'}
      </button>
    </>
  );
};

/** The three everybody is voting about. */
const TheThree: React.FC<{ state: FeedTheKrakenState; me: PlayerState }> = ({ state, me }) => {
  const part = (id: string | null, job: string, image: string) => {
    const p = getPlayer(state, id);
    return p && <li><img src={image} alt="" /><b>{p.id === me.id ? 'You' : p.name}</b><small>{job}</small></li>;
  };
  return (
    <ul className="ftk-crew3">
      {part(state.captainId, 'Captain', FTK_ASSETS.pieces.captain)}
      {part(state.lieutenantId, 'Lieutenant', FTK_ASSETS.pieces.lieutenant)}
      {part(state.navigatorId, 'Navigator', FTK_ASSETS.pieces.navigator)}
    </ul>
  );
};

/** For everybody without a hand at the wheel, with or without guns, on board or in the sea: what is it going to be? */
const ColorBet: React.FC<{ state: FeedTheKrakenState; me: PlayerState; onMove: Move }> = ({ state, me, onMove }) => {
  const mine = betOf(state, me.id);
  const { round } = state;
  return (
    <section className="ftk-bet">
      <h3>What color will it be?</h3>
      <div role="group" aria-label="Your bet on the next color">
        {(['red', 'yellow', 'blue'] as const).map((c) => {
          const stop = stopAt(state, c);
          return (
            <button key={c} type="button" data-color={c} aria-pressed={mine === c} onClick={() => { buzz(14); onMove((s) => (s.round === round ? betOnCourse(s, me.id, c) : s), () => true); }}>
              <Way color={c} /><b>{COURSE[c].name}</b>{stop && <small>{stop.winner ? `${wins(stop.winner)}!` : stop.label}</small>}
            </button>
          );
        })}
      </div>
      <p>{mine ? 'Your bet is in. You can change it until the card is on the table.' : 'Place a bet! Everybody sees it when the card turns over.'}</p>
    </section>
  );
};

const PackBag: React.FC<{ state: FeedTheKrakenState; me: PlayerState; onMove: Move }> = ({ state, me, onMove }) => {
  const [inside, setInside] = useState<readonly number[]>([]);
  const n = inside.length;
  return (
    <>
      <TheThree state={state} me={me} />
      <div className="ftk-pack">
        <figure>
          <i><Bag open />{inside.map((gun) => <img key={gun} src={FTK_ASSETS.pieces.gun} alt="" />)}</i>
          <figcaption aria-live="polite">{n === 0 ? 'Empty' : `${guns(n)} inside`}</figcaption>
        </figure>
        <div className="ftk-pistols" role="group" aria-label="Your guns">
          {Array.from({ length: me.guns }, (_, i) => {
            const packed = inside.includes(i);
            return (
              <button key={i} type="button" aria-pressed={packed} aria-label={packed ? 'Take this gun out of the bag' : 'Put this gun in the bag'} onClick={() => setInside(packed ? inside.filter((g) => g !== i) : [...inside, i])}>
                <img src={FTK_ASSETS.pieces.gun} alt="" />
              </button>
            );
          })}
        </div>
      </div>
      <ul className="ftk-ifs">
        <li><b>Enough guns?</b> They are gone, and whoever put in the most is the new captain{me.silenced ? '. Not you: a silenced player can’t be captain' : ''}.</li>
        <li><b>Too few?</b> Everybody gets their guns back.</li>
      </ul>
      <button
        type="button" className="ftk-go"
        onClick={() => onMove((s) => submitMutinyBid(s, me.id, n), (before, now) => now.phase === 'mutiny' && now.round === before.round && !(me.id in now.mutinyBids))}
      >
        {n === 0 ? 'Close the bag without a gun' : `Close the bag with ${guns(n)}`}
      </button>
    </>
  );
};

/** Which color is mine again? The answer stays covered, unless nobody else is there to see it. */
const MyColor: React.FC<{ state: FeedTheKrakenState; me: PlayerState; phones: boolean }> = ({ state, me, phones }) => (phones
  ? <HoldToSee label="Which color do I want? Hold to see"><RoleCard state={state} me={me} /></HoldToSee>
  : <p className="ftk-fine">You are a {ROLE_META[me.role].name.toLowerCase()}. Your color is {{ sailor: 'blue', pirate: 'red', cult: 'yellow' }[me.faction]}.</p>);

/** Two cards, one choice. */
const PickCard: React.FC<{
  state: FeedTheKrakenState; me: PlayerState; phones: boolean; cards: NavigationCard[]; confirm: (c: NavigationCard) => string; onPick: (id: string) => void; onWheel?: (held: boolean) => void;
}> = ({ state, me, phones, cards, confirm, onPick, onWheel }) => {
  const [id, setId] = useState<string | null>(null);
  const [turning, setTurning] = useState(false);
  const picked = cards.find((c) => c.id === id);
  return (
    <>
      <div className="ftk-courses" data-n={cards.length}>
        {cards.map((c) => (
          <button key={c.id} type="button" className="ftk-course-btn" aria-pressed={c.id === id} onClick={() => setId(c.id)}>
            <CourseCard card={c} state={state} />
          </button>
        ))}
        {onWheel && <div className="ftk-helm" data-on={turning || undefined}><Wheel turning={turning} /></div>}
      </div>
      <MyColor state={state} me={me} phones={phones} />
      {onWheel && picked
        ? <HoldButton key={picked.id} className="ftk-go" label={`${confirm(picked)}: hold the wheel`} holding="Hold on… she’s turning!" onHold={(on) => { setTurning(on); onWheel(on); }} onDone={() => onPick(picked.id)} />
        : <button type="button" className="ftk-go" disabled={!picked} onClick={() => picked && onPick(picked.id)}>{picked ? confirm(picked) : 'Tap a card first'}</button>}
    </>
  );
};

const JumpOverboard: React.FC<{ onJump: () => void }> = ({ onJump }) => {
  const [sure, setSure] = useState(false);
  if (!sure) return <button type="button" className="ftk-soft is-jump" onClick={() => setSure(true)}><LifeBuoy size={18} /> Two bad cards? You can jump overboard</button>;
  return (
    <section className="ftk-sure">
      <b>Really jump?</b>
      <p>Both cards are thrown away unseen, and you are out of the game. If your team wins in the end, you still win with them.</p>
      <div>
        <button type="button" className="ftk-soft" onClick={() => setSure(false)}>Stay on board</button>
        <button type="button" className="ftk-go" data-tone="red" onClick={onJump}>Jump!</button>
      </div>
    </section>
  );
};

/**
 * The ritual looks the same on every phone: hold to read your task, then tap a name. The cult leader picks who
 * joins them, and everyone else picks who they suspect.
 */
const Ritual: React.FC<{ state: FeedTheKrakenState; me: PlayerState; leads: boolean; ended: boolean; taps: CrewActionsProps['taps']; phones: boolean; onMove: Move }> = ({ state, me, leads, ended, taps: tapped, phones, onMove }) => {
  const [read, setRead] = useState(!phones);
  const [taps, setTaps] = useState<Record<string, number>>({});
  const alive = getAlivePlayers(state);
  const people = [...alive.filter((p) => p.id !== me.id), ...(me.overboard ? [] : [me])];
  // A leader who has chosen must not end it for the others: they still have their own tap.
  if (leads ? ended : state.guesses?.some((g) => g.by === me.id && g.round === state.round)) {
    return <div className="ftk-wait"><Check size={26} aria-hidden="true" /><b>Done</b><p>Keep your eyes on your own phone until everybody has tapped. It tells you when you may look up.</p>{tapped.of > 1 && <p><b>{tapped.done} of {tapped.of}</b> have tapped</p>}</div>;
  }
  const { phase } = state;
  const hiding = leads && phase === 'ritual_guns_stash';
  const can = new Set(leads && phase === 'ritual_conversion' ? getEligibleConversionTargets(state).map((p) => p.id) : alive.map((p) => p.id));
  const cannot = alive.filter((p) => p.id !== me.id && !can.has(p.id));
  const searched = getSearchedCrew(state).filter((p) => p.id !== me.id);
  const left = (hiding ? 3 : 1) - Object.values(taps).reduce((n, x) => n + x, 0);
  const picked = getPlayer(state, Object.keys(taps)[0]);
  const fits = hiding || (picked && picked.id !== me.id && can.has(picked.id));
  const task = !leads ? (
    <>
      <strong>Who leads the cult?</strong>
      <p>Tap the player you suspect. Nobody sees your guess before the end.</p>
      <p>Everybody has a task right now, so nobody can tell who the cult leader is.</p>
    </>
  ) : phase === 'ritual_conversion' ? (
    <>
      <strong>You are the cult leader</strong>
      <p>Tap a player: they will join your cult tonight.</p>
      {cannot.length > 0 && <p>Not possible: {listNames(cannot.map((p) => p.name))}.</p>}
    </>
  ) : hiding ? (
    <>
      <strong>You are the cult leader</strong>
      <p>Hide three guns. Every tap on a name is one gun. You may keep some yourself.</p>
    </>
  ) : (
    <>
      <strong>You are the cult leader</strong>
      <p>You search the cabins of this round’s crew and find:</p>
      <p>{searched.map((p) => <React.Fragment key={p.id}><b>{p.name}: {ROLE_META[p.role].name.toLowerCase()}</b><br /></React.Fragment>)}</p>
      <p>Now tap any name, so that you look just like the others.</p>
    </>
  );
  const choose = () => {
    if (!leads) onMove((s) => guessLeader(s, me.id, picked!.id), () => true);
    else if (phase === 'ritual_conversion') onMove((s) => resolveRitualConversion(s, picked!.id));
    else if (hiding) onMove((s) => resolveRitualGunsStash(s, taps));
    else onMove((s) => resolveRitualCultSearch(s));
  };
  return (
    <>
      {phones ? <HoldToSee label="Hold to read your task" onSeen={() => setRead(true)}><div className="ftk-letter-text">{task}</div></HoldToSee> : <div className="ftk-letter-text">{task}</div>}
      <div className="ftk-names">
        {people.map((p) => (
          <NameButton
            key={p.id} state={state} player={p} meId={me.id} on={Boolean(taps[p.id])} note={taps[p.id] ? '●'.repeat(taps[p.id]) : undefined}
            onTap={() => setTaps(!hiding ? { [p.id]: 1 } : left > 0 ? { ...taps, [p.id]: (taps[p.id] ?? 0) + 1 } : { [p.id]: 1 })}
          />
        ))}
      </div>
      <button type="button" className="ftk-go" disabled={!read || left > 0 || !fits} onClick={choose}>
        {!read ? 'First read your task' : left > 0 ? (hiding && left < 3 ? `Tap ${left} more` : 'Tap a name') : !fits ? 'Tap another name' : phones || hiding ? 'That’s my choice' : `Choose ${picked!.name}`}
      </button>
    </>
  );
};

/** Everything this player can do right now. The bar above it says what it is about. */
export const CrewActions: React.FC<CrewActionsProps> = ({ state, me, phones, tv, ended = false, taps, tips, onMove, onConsider, onWheel }) => {
  const [looked, setLooked] = useState(false);
  const mine = getActiveActors(state).includes(me.id);
  const leads = me.initialRole === 'cult_leader' && !me.overboard;
  const others = getAlivePlayers(state).filter((p) => p.id !== state.captainId);
  const tip = (id: string, title: string, text: React.ReactNode) => <CoachTip tips={tips} id={id} title={title}>{text}</CoachTip>;
  const pick = (people: PlayerState[], confirm: (p: PlayerState) => string, onPick: (id: string) => void, extra: { off?: (p: PlayerState) => string | null; tone?: string } = {}) => (
    <PickName key={`${state.phase}-${state.round}-${people.length}`} state={state} meId={me.id} people={people} confirm={confirm} onPick={onPick} {...extra} />
  );
  // Starting another round of choices must never keep a name that was picked for something else.
  useEffect(() => setLooked(false), [state.seed]);

  if (state.phase.startsWith('ritual_') && (phones || leads)) return <Ritual key={state.round} state={state} me={me} leads={leads} ended={ended} taps={taps} phones={phones} onMove={onMove} />;
  const bet = mayBet(state, me.id) && <ColorBet state={state} me={me} onMove={onMove} />;
  if (me.overboard) {
    return (
      <>
        {bet}
        <div className="ftk-wait">
          <LifeBuoy size={30} aria-hidden="true" />
          <b>You are out of the game, but not beaten</b>
          <p>If your team wins, you win too. You can still bet on the next color, but please don’t give away what you know.</p>
        </div>
      </>
    );
  }

  if (state.phase === 'role_briefing') {
    const ready = () => onMove((s) => confirmRoleBriefing(s, me.id), (_, now) => now.phase === 'role_briefing');
    return (
      <>
        {phones
          ? <HoldToSee big cover={COVER} label={looked ? 'Hold to look again' : 'Hold to see your team'} onSeen={() => setLooked(true)}><RoleCard state={state} me={me} /></HoldToSee>
          : <RoleCard state={state} me={me} />}
        <CharacterCard me={me} />
        <OnBoard crew={state.players.length} />
        {mine && <button type="button" className="ftk-go" disabled={phones && !looked} onClick={ready}>{phones && !looked ? 'First have a look' : 'I know who I am'}</button>}
        {tip('teams', 'Three teams, one ship', 'Sailors want to go east, pirates west, and the cult wants to meet the Kraken, a giant sea monster. You may lie about your team as much as you like.')}
      </>
    );
  }

  const charAbility = me.characterId && !state.phase.startsWith('ritual_') ? (
    <CharacterCard
      me={me}
      action={canUseCharacterAbility(state, me.id)}
      onUse={() => onMove((s) => useCharacterAbility(s, me.id), (_, now) => now.phase === state.phase)}
    />
  ) : null;

  if (!mine) {
    if (state.phase === 'mutiny' && me.id in state.mutinyBids) {
      return (
        <>
          <TheThree state={state} me={me} />
          <div className="ftk-wait">
            <Bag open={me.guns === 0} empty={me.guns === 0} />
            <b>{me.guns === 0 ? 'The others vote about this crew' : 'Your bag is closed'}</b>
            <p>{me.guns > 0 ? 'Nobody knows what is inside. Soon all bags are opened.' : `Guns from a mutiny are gone for good. New ones only turn up ${state.journey === 'long' ? 'with an “armed” card or in' : 'in'} a cult ritual.`}</p>
          </div>
          {charAbility}
        </>
      );
    }
    if (bet) return <>{bet}{charAbility}</>;
    return <>{charAbility}{tip('talk', 'Talk is part of the game', 'Ask questions, accuse people, make promises. Nobody has to tell the truth.')}</>;
  }

  const turnBody = (() => {
  switch (state.phase) {
    case 'appoint_team':
      return <PickTeam key={`team-${state.round}`} state={state} me={me} tv={tv} onMove={onMove} onConsider={onConsider} />;
    case 'mutiny':
      return <PackBag key={`bag-${state.round}-${state.captainId}`} state={state} me={me} onMove={onMove} />;
    case 'mutiny_tiebreak': {
      const tied = getAlivePlayers(state).filter((p) => state.mutinyTiedIds.includes(p.id));
      // With two left, naming the new captain is easier than naming the one who isn't.
      return tied.length === 2
        ? pick(tied, (p) => `${p.name} becomes captain`, (id) => onMove((s) => eliminateMutinyTieContender(s, s.mutinyTiedIds.find((x) => x !== id)!)))
        : pick(tied, (p) => `Cross out ${p.name}`, (id) => onMove((s) => eliminateMutinyTieContender(s, id)));
    }
    case 'nav_captain':
    case 'nav_lieutenant': {
      const captain = state.phase === 'nav_captain';
      const cards = (captain ? state.pendingNav?.captainDraw : state.pendingNav?.lieutenantDraw) ?? [];
      return (
        <>
          <PickCard key={state.phase + cards[0]?.id} state={state} me={me} phones={phones} cards={cards} confirm={(c) => `Put ${c.color} in the logbook`} onPick={(id) => onMove((s) => (captain ? captainPickNavCard(s, id) : lieutenantPickNavCard(s, id)))} />
          {tip('cards', 'You may lie about your cards', 'The others will ask what you had. Tell the truth, or say “I only had red ones”. Nobody can check.')}
        </>
      );
    }
    case 'nav_navigator':
      return (
        <>
          <PickCard key={`nav-${state.round}`} state={state} me={me} phones={phones} cards={state.pendingNav?.navigatorOptions ?? []} confirm={(c) => `Steer ${COURSE[c.color].way}`} onPick={(id) => onMove((s) => navigatorPlayNavCard(s, id))} onWheel={onWheel ?? (() => {})} />
          {mayJump(state)
            ? <JumpOverboard onJump={() => onMove((s) => navigatorJumpOverboard(s))} />
            : <button type="button" className="ftk-soft is-jump" disabled><LifeBuoy size={18} /> You are the last one on board, so you can’t jump</button>}
          {tip('wheel', 'Now it counts', 'Everybody will see the card you play. You may say what the other one was, or lie.')}
        </>
      );
    case 'emergency_navigator':
      return pick(others.filter((p) => p.id !== state.lieutenantId), (p) => `${p.name} takes the wheel`, (id) => onMove((s) => appointEmergencyNavigator(s, id)));
    case 'map_cabin_search':
      return pick(others, (p) => `Search ${p.name}’s cabin`, (id) => onMove((s) => resolveCabinSearch(s, id)));
    case 'map_flogging_target':
      return pick(others, (p) => `${p.name} must tell the truth`, (id) => onMove((s) => selectFloggingTarget(s, id)));
    case 'map_flogging_reveal':
      return <PutAway key={state.round} me={me} captain={getPlayer(state, state.captainId)!.name} onPut={(f) => onMove((s) => putTeamCardAway(s, f))} />;
    case 'map_flogging_turn':
      return <TurnOver key={state.round} name={getPlayer(state, state.pendingActorId)!.name} onTurn={(at) => onMove((s) => turnFloggingCard(s, at))} />;
    case 'map_tongue':
      return pick(others, (p) => `Silence ${p.name}`, (id) => onMove((s) => resolveOffWithTongue(s, id)), { tone: 'red', off: (p) => (p.silenced ? 'Already silenced' : null) });
    case 'map_feed_kraken':
      return pick(others, (p) => `Throw ${p.name} to the Kraken`, (id) => onMove((s) => resolveFeedTheKraken(s, id)), { tone: 'red' });
    case 'nav_mermaid_target':
      return pick(others, (p) => `${p.name} may listen`, (id) => onMove((s) => resolveMermaidTarget(s, id)));
    case 'nav_telescope_target':
      return pick(others, (p) => `Give it to ${p.name}`, (id) => onMove((s) => selectTelescopeTarget(s, id)));
    case 'nav_telescope_decide':
      return state.telescopeCard && (
        <>
          <div className="ftk-courses" data-n={1}><CourseCard card={state.telescopeCard} /></div>
          <MyColor state={state} me={me} phones={phones} />
          <div className="ftk-two">
            <button type="button" className="ftk-go" onClick={() => onMove((s) => decideTelescopeCard(s, true))}>Leave it on the deck</button>
            <button type="button" className="ftk-go" onClick={() => onMove((s) => decideTelescopeCard(s, false))}>Throw it into the sea</button>
          </div>
        </>
      );
    default: return null;
  }
  })();
  return <>{turnBody}{charAbility}</>;
};

/** Flogging, for whoever stands at the mast. */
const PutAway: React.FC<{ me: PlayerState; captain: string; onPut: (team: Faction) => void }> = ({ me, captain, onPut }) => {
  const [mine, setMine] = useState<Faction | null>(null);
  const lie = mine !== null && mine !== me.faction;
  return (
    <>
      <div className="ftk-truths">
        {(['sailor', 'pirate', 'cult'] as const).map((f) => (
          <button key={f} type="button" aria-pressed={mine === f} style={{ '--team': FACTION_META[f].color } as React.CSSProperties} onClick={() => setMine(f)}>
            <img src={TEAM_ART[f]} alt="" /><b>{{ sailor: 'Sailor', pirate: 'Pirate', cult: 'The cult' }[f]}</b>
          </button>
        ))}
      </div>
      <p>Captain {captain} then turns over one of the other two, without knowing which. So everybody finds out one team you are NOT on.</p>
      <button type="button" className="ftk-go" disabled={!mine || lie} onClick={() => mine && onPut(mine)}>{!mine ? 'Which team is yours?' : lie ? 'No lies here! That is not your team' : 'Put it away'}</button>
    </>
  );
};

/** Flogging, for the captain: two cards, and one of them will talk. */
const TurnOver: React.FC<{ name: string; onTurn: (at: number) => void }> = ({ name, onTurn }) => {
  const [at, setAt] = useState<number | null>(null);
  return (
    <>
      <div className="ftk-blind">
        {['left', 'right'].map((side, i) => <button key={side} type="button" aria-pressed={at === i} aria-label={`The ${side} card`} onClick={() => setAt(i)}><Unseen /></button>)}
      </div>
      <p>Not even {name} knows which card is which.</p>
      <button type="button" className="ftk-go" disabled={at === null} onClick={() => at !== null && onTurn(at)}>{at === null ? 'Tap a card' : `Turn over the ${at ? 'right' : 'left'} one`}</button>
    </>
  );
};
