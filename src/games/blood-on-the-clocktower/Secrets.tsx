import React, { useState } from 'react';
import { Mail } from 'lucide-react';
import { HoldToSee } from '../../hub/partyHold';
import { listNames, youFirst } from '../../hub/words';
import { CHARACTERS, getDistribution } from './data';
import { FACE, plainAbility, plainTip, TEAM_WORDS } from './help';
import { animalOf, CardBack, Char, TEAM_TOKEN } from './pieces';
import { byId, charName, displayAlive, isNightPhase, isTraveller, looksDead, shownAlignment, teamOf } from './scriptCore';
import type { BotcGameState, CharacterId, CharacterTeam, NightMessage, PlayerState } from './types';
import { WhisperList } from './Whispers';

/*
 * Everything only one player may see. It shows while a finger rests on the button and is gone the moment the
 * finger lifts, so nobody leaves their secrets lying open on the sofa.
 */

/** Written on the card itself, so it is no message of its own. Each belongs to the team that is told so. */
const ON_CARD: Record<string, CharacterTeam> = { 'Minion info': 'minion', 'Demon info': 'demon', 'Your alignment': 'traveller' };

/** Who this player was told is on their side. Characters can change, and then it says what it was about. */
export function sideOf(me: PlayerState): { label: string; ids: readonly string[]; lies: readonly CharacterId[]; past: boolean } | null {
  const info = [...me.nightInbox].reverse().find((m) => m.title in ON_CARD);
  if (!info) return null;
  const ids = info.highlightPlayerIds ?? [];
  const then = ON_CARD[info.title];
  const past = then !== teamOf(me.perceivedRoleId);
  const many = ids.length > 1 && then !== 'traveller';
  const label = then === 'demon'
    ? (past ? `When you were the Demon, your ${many ? 'Minions were' : 'Minion was'}:` : `Your ${many ? 'Minions' : 'Minion'}:`)
    : `${past ? `When you were a ${TEAM_WORDS[then].one}, the` : 'The'} Demon${many ? ' and your fellow Minions' : ''}${past ? (many ? ' were' : ' was') : ''}:`;
  return { label, ids, lies: then === 'demon' ? info.revealCharacterIds ?? [] : [], past };
}

/** The card of the character this player believes they are. The same frame for everybody. */
export const RoleCard: React.FC<{ state: BotcGameState; me: PlayerState }> = ({ state, me }) => {
  const c = me.perceivedRoleId;
  const team = teamOf(c);
  const evil = shownAlignment(me) === 'evil';
  const side = sideOf(me);
  const mates = (side?.ids ?? []).map((id) => byId(state, id)!);
  const lies = side?.lies ?? [];
  const gained = me.v?.gained;
  // The tip about safe lies only fits when there are any.
  const tip = team === 'demon' && !lies.length ? `By day, pretend to be a good character.${side ? '' : ' Nobody has told you who your Minion is.'}` : plainTip(c);
  return (
    <div className="ct-role">
      <header>
        <img src={TEAM_TOKEN[team]} alt="" />
        <div>
          <small>You are the</small>
          <strong>{FACE[c]} {charName(c)}</strong>
          <span data-evil={evil || undefined}>{evil ? 'Evil' : 'Good'} · {TEAM_WORDS[team].one}</span>
        </div>
      </header>
      <p>{plainAbility(c)}</p>
      {gained && <p>You also have the ability of the <b>{charName(gained)}</b>: {plainAbility(gained)}</p>}
      {mates.length > 0 && <p className="ct-mates">{side!.label} <b>{mates.map((p) => `${animalOf(p)} ${p.name}`).join(', ')}</b></p>}
      {evil && team === 'minion' && !side && <p>{state.players.filter((p) => !isTraveller(p)).length < 7 ? 'In a small town like this, nobody tells you who the Demon is.' : 'Nobody has told you who the Demon is.'}</p>}
      {lies.length > 0 && <p className="ct-mates">{side!.past ? 'Nobody had these when the game began:' : 'Safe lies, because nobody has these:'} <b>{lies.map((x) => `${FACE[x]} ${charName(x)}`).join(', ')}</b></p>}
      <p className="ct-roletip">💡 {tip}</p>
    </div>
  );
};

/** How many of each team there usually are. Everybody may know this, and it is the first thing people ask. */
export const TeamCounts: React.FC<{ state: BotcGameState; usual?: boolean }> = ({ state, usual }) => {
  const village = state.players.filter((p) => !isTraveller(p)).length;
  const guests = state.players.length - village;
  const d = getDistribution(village);
  const rows = [['townsfolk', d.townsfolk], ['outsider', d.outsiders], ['minion', d.minions], ['demon', d.demons], ...(guests ? [['traveller', guests] as const] : [])] as const;
  return (
    <ul className="ct-teams" aria-label="Who is in this town">
      {rows.map(([team, n]) => <li key={team} data-team={team}><img src={TEAM_TOKEN[team]} alt="" /><b>{n}</b> {n === 1 ? TEAM_WORDS[team].one : TEAM_WORDS[team].many}</li>)}
      {usual && <li className="is-note">Usually. Some characters change it.</li>}
    </ul>
  );
};

// ---- Messages ----

const numberOf = (id: string) => Number(id.split('_')[1]) || 0;

/** What the Storyteller has told this player, newest first. */
export const notesFor = (me: PlayerState): NightMessage[] => me.nightInbox.filter((m) => !(m.title in ON_CARD)).reverse();

/** Messages of the night that is just ending. */
export const tonight = (s: BotcGameState, me: PlayerState): NightMessage[] => notesFor(me).filter((m) => m.night === s.day);

/** Answers that come by day, after a visit to the Storyteller. */
export function byDay(s: BotcGameState, me: PlayerState): NightMessage[] {
  if (isNightPhase(s)) return [];
  const morning = (s.story ?? []).filter((e) => e.kind === 'dawn').at(-1)?.id ?? Infinity;
  return notesFor(me).filter((m) => numberOf(m.id) > morning);
}

export const NoteText: React.FC<{ state: BotcGameState; note: NightMessage }> = ({ state, note }) => {
  const people = (note.highlightPlayerIds ?? []).map((id) => byId(state, id)).filter((p): p is PlayerState => Boolean(p));
  const title = note.title in FACE_OF ? `${FACE_OF[note.title]} ${note.title}` : note.title;
  return (
    <div className="ct-note">
      <strong>{title}</strong>
      {note.isGrimoireView ? (
        <ul className="ct-grim">{note.body.split(' · ').map((x) => { const [who, what] = x.split(': '); return <li key={x}><b>{who}</b> {what}</li>; })}</ul>
      ) : (
        <>
          {(people.length > 0 || note.revealCharacterIds) && (
            <div className="ct-faces">
              {people.map((p) => <span key={p.id}><i aria-hidden="true">{animalOf(p)}</i>{p.name}</span>)}
              {note.revealCharacterIds?.map((c) => <Char key={c} c={c} />)}
            </div>
          )}
          <p>{note.body}</p>
          {note.detail && <p>{note.detail}</p>}
        </>
      )}
    </div>
  );
};
const FACE_OF: Record<string, string> = Object.fromEntries(Object.values(CHARACTERS).map((c) => [c.name, FACE[c.id]]));

/** For a night without news: something that helps people who have not played this often. */
const ADVICE = [
  'Ask your neighbors who they are. Some secrets are about people who sit side by side.',
  'Say something early, true or not. People who keep quiet look suspicious.',
  'No character is in the game twice. If two people say they are the same one, somebody is lying.',
  'Nobody can tell that you learned nothing. You may make something up.',
  'The Town page on your phone remembers who said what, and who voted for whom.',
  'Voting is free while you are alive. Only the last vote of the dead is gone once they use it.',
  'If you execute nobody, the Demon still kills at night. So don’t wait for too long.',
  'The Demon picks its victims for a reason. Who died, and what did they know?',
] as const;
const FOR_EVIL = [
  'Have a story ready: who are you, and what did you learn? A name or a number makes it sound true.',
  'Say something early. People who keep quiet look suspicious.',
  'Pretend to be somebody nobody else claims to be. If two say the same, one of them is lying.',
  'Ask questions. Whoever asks a lot looks innocent.',
  'Don’t defend another evil player too loudly. If one of you is found out, both are.',
  'If another evil player is lost anyway, vote against them. It makes you look good.',
  'When a good player is about to die, lean back and let it happen.',
  'Doubt is your friend: “Maybe they are drunk, and don’t know it.”',
] as const;
const FOR_GHOSTS = [
  'You have one last vote. Save it for the day that decides everything.',
  'You can say anything now: nobody can kill you twice. What did you see, and whom do you suspect?',
  'Who looks relieved that you are gone?',
] as const;

function tipFor(s: BotcGameState, me: PlayerState): string {
  const list = !displayAlive(s, me) && !looksDead(s, me) ? FOR_GHOSTS.slice(me.hasGhostVote ? 0 : 1) : shownAlignment(me) === 'evil' ? FOR_EVIL : ADVICE;
  return list[(s.day * 3 + me.seatIndex) % list.length];
}

/** In a room everybody gets a message, so nobody can tell whose is important. */
const BlankNote: React.FC<{ state: BotcGameState; me: PlayerState; alone: boolean }> = ({ state, me, alone }) => {
  const lost = state.chosen?.some((x) => x.by === me.id && x.day === state.day && x.lost);
  const news = lost ? 'You were about to find something out, and suddenly everything went dark. The morning will show why.'
    : looksDead(state, me) ? 'Everybody thinks you are a ghost, but you live on. After a day on which nobody dies, you kill again.'
    : !displayAlive(state, me) ? 'You are dead, so nothing can happen to you at night.'
    : 'Nobody told you anything tonight.';
  return (
    <div className="ct-note">
      <strong>{lost ? '🌙 And then…' : '🌙 A quiet night'}</strong>
      <p>{news}{alone || lost || state.day > 2 ? '' : ' Everybody gets a message, so nobody can tell whose is important.'}</p>
      {!lost && <p className="ct-roletip">💡 {tipFor(state, me)}</p>}
    </div>
  );
};

/** What this player did in one night. Not whether it worked: nobody tells them that. */
const OwnChoice: React.FC<{ state: BotcGameState; me: PlayerState; night: number }> = ({ state, me, night }) => {
  const name = (id: string) => (id === me.id ? 'yourself' : byId(state, id)?.name ?? '');
  const guess = state.guesses?.find((g) => g.by === me.id && g.day === night);
  const chosen = (state.chosen ?? []).filter((x) => x.by === me.id && x.day === night);
  return (
    <>
      {guess && <p className="ct-own">🔎 You {shownAlignment(me) === 'evil' ? 'tapped' : 'suspected'}: <b>{name(guess.who)}</b></p>}
      {chosen.map((x) => (
        <p key={x.key} className="ct-own">
          👆 You chose: <b>{x.ids.length ? `${listNames(x.ids.map(name))}${x.character ? ` as the ${charName(x.character)}` : ''}` : x.character ? `the ${charName(x.character)}` : x.say ? `“${x.say}”` : 'nobody'}</b>
        </p>
      ))}
    </>
  );
};

export const ENVELOPE = <Mail className="ct-envelope" strokeWidth={1.3} aria-hidden="true" />;
/** The back of a secret card. */
export const COVER = <CardBack />;

/** One or more secret messages. `open`: nobody else can see this screen, so there is nothing to hide. */
export const Letter: React.FC<{ state: BotcGameState; me: PlayerState; notes: readonly NightMessage[]; open: boolean; label: string; onPutAway: () => void }> = ({ state, me, notes, open, label, onPutAway }) => {
  const [read, setRead] = useState(open);
  const text = notes.length ? <div className="ct-notes">{notes.map((n) => <NoteText key={n.id} state={state} note={n} />)}</div> : <BlankNote state={state} me={me} alone={open} />;
  return (
    <section className="ct-letter" aria-label="A secret message">
      {open ? text : <HoldToSee big cover={ENVELOPE} label="Hold to read" onSeen={() => setRead(true)}>{text}</HoldToSee>}
      <button type="button" className="ct-go" disabled={!read} onClick={onPutAway}>{read ? label : 'First read it'}</button>
    </section>
  );
};

// ---- The shelf ----

/** Everything only this player knows. On a phone it is one card that turns over while a finger holds it. */
export const SecretShelf: React.FC<{ state: BotcGameState; me: PlayerState; covered: boolean; oneByOne: boolean }> = ({ state, me, covered, oneByOne }) => {
  const reading = state.phase === 'night_info' && !me.nightReady;
  // Everybody has a page for every night that is over. A page less would tell the neighbors who learns nothing.
  const last = isNightPhase(state) && (reading || state.phase !== 'night_info') ? state.day - 1 : state.day;
  const pages = Array.from({ length: last }, (_, i) => i + 1).reverse()
    .map((night) => ({ night, notes: notesFor(me).filter((m) => m.night === night) }))
    .filter(({ night, notes }) => covered || notes.length > 0 || [...(state.guesses ?? []), ...(state.chosen ?? [])].some((x) => x.by === me.id && x.day === night));
  const secrets: { id: string; label: string; what: React.ReactNode; letter?: boolean }[] = [
    { id: 'me', label: 'Who you are', what: <RoleCard state={state} me={me} /> },
    ...((state.whispers ?? []).some((w) => w.from === me.id || w.to === me.id) ? [{ id: 'whispers', label: 'Whispers', letter: true, what: <WhisperList state={state} me={me} /> }] : []),
    ...pages.map(({ night, notes }) => ({
      id: `n${night}`, label: `Night ${night}`, letter: true,
      what: (
        <div className="ct-notes">
          {notes.length ? notes.map((n) => <NoteText key={n.id} state={state} note={n} />) : covered && <div className="ct-note"><strong>🌙 Night {night}</strong><p>Nobody told you anything.</p></div>}
          <OwnChoice state={state} me={me} night={night} />
        </div>
      ),
    })),
  ];
  const [picked, setPicked] = useState('me');
  const now = secrets.find((x) => x.id === picked) ?? secrets[0];
  if (!covered) return <div className="ct-secrets">{secrets.map((x) => <section key={x.id}><h3>{x.label}</h3>{x.what}</section>)}</div>;
  if (!oneByOne) {
    return (
      <div className="ct-secrets">
        <h3>Your secrets</h3>
        {secrets.map((x) => <HoldToSee key={x.id} label={`${x.label}: hold to ${x.letter ? 'read' : 'see'}`}>{x.what}</HoldToSee>)}
      </div>
    );
  }
  return (
    <div className="ct-secrets">
      {secrets.length > 1 && (
        <div className="ct-shelf" role="group" aria-label="Your secrets">
          {secrets.map((x) => <button key={x.id} type="button" aria-pressed={x === now} onClick={() => setPicked(x.id)}>{x.letter && <Mail size={16} aria-hidden="true" />}{x.label}</button>)}
        </div>
      )}
      <HoldToSee key={now.id} big cover={now.letter ? ENVELOPE : COVER} label={now.letter ? 'Hold to read' : 'Hold to see it'}>{now.what}</HoldToSee>
      <p className="ct-fine">It stays covered until you hold the button down.</p>
    </div>
  );
};

/** Who says they are this character. */
export const claimedBy = (s: BotcGameState, c: CharacterId, meId: string | null): string | undefined => {
  const names = s.players.filter((p) => p.publicClaim === c).map((p) => (p.id === meId ? 'You' : p.name));
  return names.length ? `${listNames(youFirst(names))} ${names.length > 1 || names[0] === 'You' ? 'say' : 'says'}: “That’s me!”` : undefined;
};
