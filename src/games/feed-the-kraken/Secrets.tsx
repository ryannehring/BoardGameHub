import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mail, Sparkles } from 'lucide-react';
import { useMatchMemory } from '../../hub/partyCoach';
import { HoldToSee } from '../../hub/partyHold';
import { FTK_ASSETS } from './assets';
import { ROLE_META, teamCounts } from './data';
import { getCharacterDef, getCultLeader, getPlayer } from './engine';
import { animalOf, MiniCourse } from './pieces';
import { COURSE, listNames } from './story';
import type { Faction, FeedTheKrakenState, NavigationCard, PlayerState, PrivateIntelEntry, RoleId } from './types';

/*
 * Everything only one player may see. It shows while a finger rests on the button and is gone the
 * moment the finger lifts, so nobody leaves their team lying open on the sofa.
 */

export const ROLE_ART: Record<RoleId, string> = {
  sailor: FTK_ASSETS.cards.sailor, pirate: FTK_ASSETS.cards.pirate, cult_leader: FTK_ASSETS.cards.cultLeader, cultist: FTK_ASSETS.cards.cultist,
};

/** The face of each team. */
export const TEAM_ART: Record<Faction, string> = { sailor: ROLE_ART.sailor, pirate: ROLE_ART.pirate, cult: ROLE_ART.cult_leader };

/** Who this player knows, and how. During setup (role_briefing), only pirates see who is on their team. */
function teammatesOf(state: FeedTheKrakenState, me: PlayerState): { heading: string; members: PlayerState[]; emptyText?: string } | null {
  if (me.role === 'pirate') {
    // As it was at the start: a name that is missing later would tell the pirates whom the cult has recruited.
    const mates = state.players.filter((p) => p.initialRole === 'pirate' && p.id !== me.id);
    if (!mates.length) return { heading: 'On your team', members: [], emptyText: 'You are the only pirate this time.' };
    return { heading: state.phase === 'role_briefing' ? 'On your team' : 'Started on your team', members: mates };
  }
  if (state.phase === 'role_briefing') return null;
  if (me.role === 'cult_leader') {
    const followers = state.players.filter((p) => p.faction === 'cult' && p.id !== me.id);
    return { heading: 'On your team', members: followers, emptyText: 'No followers yet.' };
  }
  if (me.role === 'cultist') {
    const leader = getCultLeader(state);
    return leader ? { heading: 'Your cult leader', members: [leader] } : null;
  }
  return null;
}

const COLOR_OF = { sailor: 'blue', pirate: 'red', cult: 'yellow' } as const;

/** The same frame for every team: the color of the edge must not tell the neighbors anything. */
export const RoleCard: React.FC<{ state: FeedTheKrakenState; me: PlayerState }> = ({ state, me }) => {
  const team = teammatesOf(state, me);
  return (
    <div className="ftk-role">
      <img src={ROLE_ART[me.role]} alt="" />
      <div>
        <strong>You are {me.role === 'cult_leader' ? 'the' : 'a'} {ROLE_META[me.role].name.toLowerCase()}</strong>
        <p>{ROLE_META[me.role].description}</p>
        <p>Your color: <b>{COURSE[COLOR_OF[me.faction]].name.toLowerCase()}</b></p>
        {team && (
          <div className="ftk-role-team" aria-label={team.heading}>
            <span className="ftk-role-team-label">{team.heading}</span>
            {team.members.length > 0 ? (
              <ul>
                {team.members.map((p) => (
                  <li key={p.id} className="ftk-role-mate">
                    <span aria-hidden="true">{animalOf(p)}</span>
                    <b>{p.name}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ftk-role-team-empty">{team.emptyText}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** A player's once-per-voyage Character ability card (separate from their secret team role). */
export const CharacterCard: React.FC<{
  me: PlayerState;
  action?: { allowed: boolean; reason?: string };
  onUse?: () => void;
}> = ({ me, action, onUse }) => {
  const def = getCharacterDef(me.characterId);
  if (!def) return null;
  return (
    <div className="ftk-char" data-used={me.characterUsed || undefined} aria-label={`Character card: ${def.name}`}>
      <div className="ftk-char-head">
        <span><Sparkles size={15} aria-hidden="true" /> {def.name}</span>
        <em>{me.characterUsed ? 'Used' : def.title}</em>
      </div>
      <p>{def.description}</p>
      <small>When: {def.timing}</small>
      {onUse && action && (
        <button type="button" className="ftk-soft ftk-char-btn" disabled={!action.allowed} onClick={onUse}>
          {action.allowed ? `Use ${def.title}` : action.reason ?? 'Not now'}
        </button>
      )}
    </div>
  );
};

/** Everybody may know this, and it is the first thing people ask. */
export const OnBoard: React.FC<{ crew: number }> = ({ crew }) => {
  const { sailors, pirates, cult } = teamCounts(crew);
  return (
    <ul className="ftk-onboard" aria-label="Who is on board">
      {([['blue', sailors], ['red', pirates], ['yellow', cult]] as const).map(([color, text]) => <li key={color} data-color={color}><i />{text}</li>)}
    </ul>
  );
};

/** The back of a secret card. */
export const COVER = <img src={FTK_ASSETS.cards.ritual} alt="" />;

// ---- Letters ----

export interface Letter { id: string; round: number; title: string; text: string; cards?: NavigationCard[] }

/** After a ritual every phone gets a letter, so nobody can tell who got a real one. */
export function lettersFor(state: FeedTheKrakenState, me: PlayerState): Letter[] {
  const intel = state.privateIntel[me.id] ?? [];
  const real = intel
    .filter((x) => x.kind !== 'role_briefing')
    .map((x): Letter => ({ id: x.id, round: x.round, title: x.title, text: x.detail, cards: x.cards }));
  const blank = (state.story ?? []).flatMap((e): Letter[] => {
    if (e.kind !== 'ritual_done' || intel.some((x) => x.round === e.round && FROM_RITUALS.includes(x.kind))) return [];
    const text = {
      conversion: 'The tentacles passed you by tonight. You are still on your old team.',
      guns_stash: 'You looked under your pillow, but there is no gun for you.',
      cult_cabin_search: 'The cult leader has been sneaking around. You found nothing missing.',
    }[e.ritual];
    return [{ id: `blank-${e.id}`, round: e.round, title: 'Nothing has changed for you', text: `${text} Everybody got a letter, so nobody can tell whose is important.` }];
  });
  return [...real, ...blank].sort((a, b) => b.round - a.round);
}
const FROM_RITUALS: PrivateIntelEntry['kind'][] = ['conversion', 'guns_stash', 'cult_search'];

export const LetterText: React.FC<{ letter: Letter }> = ({ letter }) => (
  <div className="ftk-letter-text">
    <strong>{letter.title}</strong>
    {letter.cards && <div className="ftk-minis">{letter.cards.map((c) => <MiniCourse key={c.id} card={c} />)}</div>}
    <p>{letter.text}</p>
  </div>
);

/**
 * Letters this device has not put away yet, oldest first. It remembers them, because phones reload their pages at any
 * time. A device that joins a running match starts with the latest ones.
 */
export function useLetters(state: FeedTheKrakenState | null, me: PlayerState | null) {
  const all = useMemo(() => (state && me ? lettersFor(state, me) : []), [state, me]);
  const [saved, save] = useMatchMemory<string[] | null>('bgh.feed-the-kraken.letters', state && me ? `${state.seed}-${me.id}` : '', null);
  const put = saved ?? all.filter((l) => l.round < state!.round - 1).map((l) => l.id);
  const latest = useRef({ put, save });
  latest.current = { put, save };
  const isNew = Boolean(state && me && !saved);
  useEffect(() => { if (isNew) latest.current.save(latest.current.put); }, [isNew]);
  const waiting = all.filter((l) => !put.includes(l.id)).reverse();
  const putAway = useCallback((id: string) => {
    if (!latest.current.put.includes(id)) latest.current.save([...latest.current.put, id]);
  }, []);
  // Nobody has to read the same letter twice, even if something else came up in between.
  const [read, setRead] = useState<readonly string[]>([]);
  return {
    all, waiting,
    isRead: (id: string) => read.includes(id),
    markRead: (id: string) => setRead((r) => (r.includes(id) ? r : [...r, id])),
    putAway,
  };
}

const ENVELOPE = <Mail className="ftk-envelope" strokeWidth={1.3} aria-hidden="true" />;

/** `open`: nobody else can see this screen, so there is nothing to hide. */
export const SealedLetter: React.FC<{
  letter: Letter; open?: boolean; read: boolean; /** Something is waiting behind it. */ next?: string; onRead: () => void; onHold: (held: boolean) => void; onPutAway: () => void;
}> = ({ letter, open, read: seen, next, onRead, onHold, onPutAway }) => {
  const read = seen || Boolean(open);
  return (
    <section className="ftk-letter" aria-label="A secret letter">
      {open ? <LetterText letter={letter} /> : <HoldToSee big cover={ENVELOPE} label={seen ? 'Hold to read it again' : 'Hold to read'} onSeen={onRead} onHold={onHold}><LetterText letter={letter} /></HoldToSee>}
      <button type="button" className="ftk-go" disabled={!read} onClick={onPutAway}>{!read ? 'First read it' : next ?? 'Put it away'}</button>
    </section>
  );
};

interface Secret { id: string; label: string; what: React.ReactNode; letter?: boolean }

/** Everything only this player knows. On a phone it is one card that turns over while a finger holds it. */
export const SecretShelf: React.FC<{ state: FeedTheKrakenState; me: PlayerState; letters: readonly Letter[]; /** Covered until a finger holds the button. */ covered: boolean; oneByOne: boolean }> = ({
  state, me, letters, covered, oneByOne,
}) => {
  const guesses = (state.guesses ?? []).filter((g) => g.by === me.id).map((g) => getPlayer(state, g.who)?.name ?? '');
  const secrets: Secret[] = [
    { id: 'team', label: 'Your team', what: <RoleCard state={state} me={me} /> },
    ...letters.map((l) => ({ id: l.id, label: `Round ${l.round}`, what: <LetterText letter={l} />, letter: true })),
    ...(guesses.length ? [{ id: 'guesses', label: 'Your guesses', what: <div className="ftk-letter-text"><strong>Who you think leads the cult</strong><p>{listNames([...new Set(guesses)])}</p></div> }] : []),
  ];
  const [picked, setPicked] = useState('team');
  const now = secrets.find((s) => s.id === picked) ?? secrets[0];
  if (!covered) {
    return <div className="ftk-secrets">{secrets.map((s) => <section key={s.id}><h3>{s.letter ? `${s.label}: what you found out` : s.label}</h3>{s.what}</section>)}</div>;
  }
  if (!oneByOne) {
    return (
      <div className="ftk-secrets">
        <h3>Your secrets</h3>
        {secrets.map((s) => <HoldToSee key={s.id} label={`${s.label}: hold to ${s.letter ? 'read' : 'see'}`}>{s.what}</HoldToSee>)}
      </div>
    );
  }
  return (
    <div className="ftk-secrets">
      {secrets.length > 1 && (
        <div className="ftk-shelf" role="group" aria-label="Your secrets">
          {secrets.map((s) => <button key={s.id} type="button" aria-pressed={s === now} onClick={() => setPicked(s.id)}>{s.letter && <Mail size={16} aria-hidden="true" />}{s.label}</button>)}
        </div>
      )}
      <HoldToSee key={now.id} big cover={now.letter ? ENVELOPE : COVER} label={now.letter ? 'Hold to read' : 'Hold to see it'}>{now.what}</HoldToSee>
      <p className="ftk-fine">It stays covered until you hold the button down.</p>
    </div>
  );
};

/** Whoever steered last round has no job in this one. */
export const RESTS = 'Rests this round';

export const publicTags = (state: FeedTheKrakenState, id: string) => {
  const p = getPlayer(state, id)!;
  return [
    p.overboard && 'Overboard',
    p.silenced && 'Silenced',
    p.offDuty && !p.overboard && id !== state.captainId && RESTS,
    p.floggedNotFaction && { sailor: 'Not a sailor', pirate: 'Not a pirate', cult: 'Not in the cult' }[p.floggedNotFaction],
  ].filter((t): t is string => Boolean(t));
};
