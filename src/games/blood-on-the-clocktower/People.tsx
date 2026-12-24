import React, { useLayoutEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { useMatchMemory } from '../../hub/partyCoach';
import { listNames } from '../../hub/words';
import { FACE, myAbility, plainAbility, TEAM_WORDS } from './help';
import { animalOf } from './pieces';
import { byId, charName, displayAlive, isTraveller, teamOf } from './scriptCore';
import { count, votes } from './story';
import type { BotcGameState, PlayerState, StoryEvent } from './types';

/* What everybody may know about everybody: who they say they are, what they said, and how they voted. */

// ---- Notes ----

export interface Note { mark?: string; text?: string }
export type Notes = Readonly<Record<string, Note>>;
const NO_NOTES: Notes = {};

export const MARKS: readonly (readonly [string, string])[] = [['👍', 'I trust them'], ['🤔', 'Not sure'], ['😈', 'Suspicious']];

/** What this player thinks of the others. It never leaves this device. */
export function useNotes(match: string): [Notes, (id: string, patch: Note) => void] {
  const [notes, save] = useMatchMemory<Notes>('bgh.clocktower.notes', match, NO_NOTES);
  return [notes, (id, patch) => save({ ...notes, [id]: { ...notes[id], ...patch } })];
}

// ---- One player ----

type Counted = Extract<StoryEvent, { kind: 'counted' }>;
type Nominated = Extract<StoryEvent, { kind: 'nominated' }>;
type Shot = Extract<StoryEvent, { kind: 'shot' }>;
const isCounted = (e: StoryEvent): e is Counted => e.kind === 'counted';
const isNominated = (e: StoryEvent): e is Nominated => e.kind === 'nominated';

const lifeOf = (s: BotcGameState, p: PlayerState): string =>
  s.phase === 'game_over' ? (displayAlive(s, p) ? 'Alive to the end' : 'Dead')
  : displayAlive(s, p) ? (s.onTheBlock?.playerId === p.id ? 'About to die' : 'Alive') : p.hasGhostVote ? 'Dead, 1 vote left' : 'Dead, no vote left';

/** Everything the town knows about one player, and this player’s own notes. `state` is what this screen has told so far. */
export const PersonDetail: React.FC<{ state: BotcGameState; player: PlayerState; meId: string | null; note?: Note; onNote?: (patch: Note) => void; children?: React.ReactNode }> = ({
  state, player: p, meId, note, onNote, children,
}) => {
  const over = state.phase === 'game_over';
  const c = over ? p.roleId : p.publicClaim;
  const me = p.id === meId;
  const said = state.speeches.filter((x) => x.playerId === p.id).reverse();
  const told = state.story ?? [];
  const nameOf = (id: string | null) => (id === meId ? 'you' : byId(state, id)?.name ?? 'the Storyteller');
  const voted = told.filter(isCounted).filter((e) => e.voters.includes(p.id));
  const accused = told.filter(isNominated).filter((e) => e.byId === p.id);
  const accusedBy = told.filter(isNominated).filter((e) => e.whoId === p.id);
  const whispered = [...new Set((state.whispers ?? []).flatMap((w) => (w.from === p.id ? [`${nameOf(w.to)} (day ${w.day})`] : w.to === p.id ? [`${nameOf(w.from)} (day ${w.day})`] : [])))];
  const facts: [string, string][] = [
    ...(voted.length ? [['Voted for', listNames(voted.map((e) => `${nameOf(e.whoId)} (day ${e.day})`))] as [string, string]] : []),
    ...(accused.length ? [['Nominated', listNames(accused.map((e) => `${nameOf(e.whoId)} (day ${e.day})`))] as [string, string]] : []),
    ...accusedBy.map((e): [string, string] => {
      const end = told.find((x): x is Counted => isCounted(x) && x.id > e.id && x.whoId === p.id);
      return [`Nominated by ${nameOf(e.byId)}`, `Day ${e.day}${end ? `, ${votes(end.votes)}` : ''}`];
    }),
    ...(whispered.length ? [['Whispered with', listNames(whispered)] as [string, string]] : []),
  ];
  return (
    <div className="ct-person">
      <header>
        <i aria-hidden="true">{animalOf(p)}</i>
        <div>
          <span>{lifeOf(state, p)}</span>
          {c ? <strong>{over ? '' : isTraveller(p) ? 'Traveller: ' : me ? 'You say: ' : 'Says: '}{FACE[c]} {charName(c)}</strong> : <strong>{me ? 'You have not said who you are' : 'Has not said who they are'}</strong>}
        </div>
      </header>
      {c && <p><b>{TEAM_WORDS[teamOf(c)].one}.</b> {me ? plainAbility(c) : `“${myAbility(c)}”`}</p>}
      {children}
      {onNote && !me && !over && (
        <section>
          <h3>What do you think? <small>Only you see this</small></h3>
          <div className="ct-marks" role="group" aria-label={`What you think of ${p.name}`}>
            {MARKS.map(([mark, label]) => <button key={mark} type="button" aria-pressed={note?.mark === mark} onClick={() => onNote({ mark: note?.mark === mark ? undefined : mark })}><i aria-hidden="true">{mark}</i> {label}</button>)}
          </div>
          <textarea aria-label={`Your notes about ${p.name}`} placeholder="Your notes" rows={2} maxLength={300} value={note?.text ?? ''} onChange={(e) => onNote({ text: e.target.value })} />
        </section>
      )}
      {said.length > 0 && (
        <section>
          <h3>{me ? 'What you said' : `What ${p.name} said`}</h3>
          <ul className="ct-quotes">{said.map((x) => <li key={x.id}><small>Day {x.day}</small>{x.text}</li>)}</ul>
        </section>
      )}
      {facts.length > 0 && (
        <section>
          <h3>{whispered.length ? 'Votes and whispers' : 'Votes'}</h3>
          <dl>{facts.map(([what, who], i) => <div key={what + i}><dt>{what}</dt><dd>{who}</dd></div>)}</dl>
        </section>
      )}
    </div>
  );
};

// ---- Everybody ----

/** In seat order, so the list goes around the table like the clock. */
export const TownList: React.FC<{ state: BotcGameState; meId: string | null; away: ReadonlySet<string>; notes: Notes; onOpen: (id: string) => void }> = ({
  state, meId, away, notes, onOpen,
}) => (
  <div className="ct-town">
    <p>{state.phase === 'game_over' ? 'This is who everybody was. Tap a name for what they said and how they voted.' : 'Everybody sits like this. The players right above and below somebody are their neighbors.'}</p>
    <ul>
      {state.players.map((p) => {
        const over = state.phase === 'game_over';
        const c = over ? p.roleId : p.publicClaim;
        const life = lifeOf(state, p);
        return (
          <li key={p.id} data-dead={!displayAlive(state, p) || undefined} data-me={p.id === meId || undefined} data-block={state.onTheBlock?.playerId === p.id || undefined}>
            <button type="button" onClick={() => onOpen(p.id)}>
              <i aria-hidden="true">{animalOf(p)}</i>
              <span>
                <b>{p.id === meId ? 'You' : p.name}{p.sub ? <i role="img" aria-label="the computer plays for them">🤖</i> : away.has(p.id) && <Moon size="0.85em" aria-label="phone asleep" />}</b>
                {over ? <small className="is-role" data-team={teamOf(p.roleId)}>{FACE[p.roleId]} {charName(p.roleId)}, {TEAM_WORDS[teamOf(p.roleId)].one}</small> : <small>{[life !== 'Alive' && life, c ? `${isTraveller(p) ? 'Traveller' : p.id === meId ? 'You say' : 'Says'}: ${charName(c)}` : life === 'Alive' && (p.id === meId ? 'You have not said who you are' : 'Has not said who they are')].filter(Boolean).join('. ')}</small>}
                {!over && c && <small className="is-can">{p.id === meId ? plainAbility(c) : `“${myAbility(c)}”`}</small>}
                {!over && notes[p.id]?.text && <small className="is-note">{notes[p.id].text}</small>}
              </span>
              {!over && notes[p.id]?.mark && <em aria-label={MARKS.find(([m]) => m === notes[p.id].mark)?.[1]}>{notes[p.id].mark}</em>}
            </button>
          </li>
        );
      })}
    </ul>
  </div>
);

// ---- What was said, and how the town voted ----

/** “I’m the Chef. Night 1: …” without the first sentence: the name of the character stands next to it. */
const withoutClaim = (text: string) => text.replace(/^(I’m|I am|Still) the [^.!]+[.!]\s*/, '');

/** For the shared screen: the last thing worth knowing from everybody, newest first, and only as many as fit. */
export const TownClues: React.FC<{ state: BotcGameState }> = ({ state }) => {
  const list = useRef<HTMLUListElement>(null);
  /** How many did not fit. They are in the next column, where nobody sees them. */
  const [hidden, setHidden] = useState(0);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const look = () => {
      const items = Array.from(el.children) as HTMLElement[];
      setHidden(items.filter((x) => x.offsetLeft > items[0].offsetLeft + 8).length);
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [state.speeches]);
  const clues = new Map<string, { id: string; day: number; text: string }>();
  for (const x of [...state.speeches].reverse()) {
    const text = withoutClaim(x.text);
    if (!x.small && text && !clues.has(x.playerId)) clues.set(x.playerId, { id: x.id, day: x.day, text });
  }
  if (!clues.size) return null;
  return (
    <section className="ct-clues">
      <h3>What people say they know</h3>
      <ul ref={list}>
        {[...clues].map(([id, x]) => {
          const p = byId(state, id)!;
          return (
            <li key={x.id} data-dead={!displayAlive(state, p) || undefined}>
              <i aria-hidden="true">{animalOf(p)}</i>
              <p><b>{p.name}{p.publicClaim && !isTraveller(p) && <span> {FACE[p.publicClaim]} {charName(p.publicClaim)}?</span>}</b>{x.text}</p>
            </li>
          );
        })}
      </ul>
      {/* Always there, or the list would change its size because of it. */}
      <p>{hidden > 0 ? `And ${hidden} more: tap “Town” on your phone.` : '\u00a0'}</p>
    </section>
  );
};

/** What everybody has said, newest first. */
export const TownTalk: React.FC<{ state: BotcGameState; meId: string | null; most?: number }> = ({ state, meId, most = 6 }) => {
  const said = [...state.speeches].reverse().slice(0, most);
  return (
    <section className="ct-said">
      <h3>What people said</h3>
      {said.length ? (
        <ul>
          {said.map((x) => {
            const p = byId(state, x.playerId)!;
            return <li key={x.id} data-old={x.day < state.day || undefined}><i aria-hidden="true">{animalOf(p)}</i><p><b>{p.id === meId ? 'You' : p.name}{x.day < state.day && <small> Day {x.day}</small>}</b>{x.text}</p></li>;
          })}
        </ul>
      ) : <p>Nobody has said who they are yet.</p>}
    </section>
  );
};

/** The votes of today, with everybody who raised a hand, and the shots. */
export const VotesToday: React.FC<{ state: BotcGameState; meId: string | null }> = ({ state, meId }) => {
  const all = (state.story ?? []).filter((e) => e.day === state.day);
  const today = all.filter((e): e is Counted | Shot => isCounted(e) || e.kind === 'shot').reverse();
  /** What it means now. More votes for somebody else, and they are safe after all. */
  const fate = (e: Counted): string =>
    e.exile ? (e.votes >= e.needed ? 'sent away' : 'may stay')
    : all.some((x) => x.kind === 'execution' && x.whoId === e.whoId && x.id > e.id) ? 'executed'
    : state.onTheBlock?.playerId === e.whoId ? 'about to die' : e.result === 'tie' ? 'a tie' : 'safe';
  if (!today.length) return null;
  const name = (id: string) => (id === meId ? 'You' : byId(state, id)!.name);
  return (
    <section className="ct-votes">
      <h3>{today.every(isCounted) ? 'Votes today' : 'Today'}</h3>
      <ul>
        {today.map((e) => {
          const who = byId(state, e.whoId)!;
          if (e.kind === 'shot') return <li key={e.id} data-shot><b>🏹 {name(e.byId)} shot {e.whoId === meId ? 'you' : who.name}</b><span>{e.hit ? 'Dead' : 'Nothing happened'}</span></li>;
          return (
            <li key={e.id} data-block={state.onTheBlock?.playerId === e.whoId || undefined}>
              <b>{animalOf(who)} {name(e.whoId)}</b>
              <span>{count(e.votes)} of {e.needed}: {fate(e)}</span>
              <i aria-label={e.voters.length ? `Voted yes: ${listNames(e.voters.map(name))}` : 'Nobody voted'}>{e.voters.map((id) => animalOf(byId(state, id)!)).join(' ') || 'Nobody'}</i>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

/** For everybody’s first day: what one does here. */
export const DayGuide: React.FC = () => (
  <section className="ct-guide">
    <h3>What happens now?</h3>
    <ol>
      <li><i aria-hidden="true">🌙</i><p><b>Night.</b> Look at your phone in secret. Tap something, even if you only guess.</p></li>
      <li><i aria-hidden="true">💬</i><p><b>Day.</b> Talk! Who are you, and what do you know? You may lie.</p></li>
      <li><i aria-hidden="true">👉</i><p><b>Nominate</b> somebody on your phone if you think they are the Demon.</p></li>
      <li><i aria-hidden="true">✋</i><p><b>Vote.</b> With enough votes, they die when the day ends.</p></li>
    </ol>
  </section>
);
