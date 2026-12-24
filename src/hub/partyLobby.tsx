import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, Check, LogOut, Minus, Pencil, Plus, Smartphone, Tv, UserMinus, Users } from 'lucide-react';
import { JackboxJoinCard } from './JackboxJoinCard';
import type { GameType, LobbyMember, LobbyState } from './lanSync';
import { HelpButton, HowToCards, savePlayerName, savedPlayerName, type HowToCard } from './partyCoach';
import { SeedInputRow } from './SeedControls';
import { useIsPhone } from './useViewport';
import { badgeFit, isMadeUp, isSamePerson, listNames } from './words';
import './partyLobby.css';

/*
 * The way into a party game: a first screen, a waiting room for a player's own device, and "Who are
 * you?" for a phone that comes back. Colors come from --pc-accent, --pc-ink and --pc-panel, plus
 * --pl-bar and --pl-raised, on any parent.
 */

/** How a player shows up before the game: a picture, an animal, or initials on a color. */
export interface PartyLook { image?: string; emoji?: string; badge?: string; color?: string }

export const LookDot: React.FC<{ look: PartyLook }> = ({ look }) => (
  <i className="pl-dot" data-emoji={look.emoji ? '' : undefined} style={{ background: look.color }} aria-hidden="true">
    {look.image ? <img src={look.image} alt="" /> : look.emoji ?? (look.badge && <span style={badgeFit(look.badge)}>{look.badge}</span>)}
  </i>
);

/**
 * The waiting room without its ghosts: somebody opened the link, never gave a name and has gone again, often
 * because they went on in another browser. Or they closed the tab, opened the link again at once, and are in the
 * room twice. No match waits for a ghost. If they look again, they are back.
 * `here`: the devices somebody is looking at, or null while that is not known.
 */
export const withoutGhosts = (lobby: LobbyState, here: readonly string[] | null, me: string): LobbyState => ({
  ...lobby,
  members: lobby.members.filter((m) => !here || m.clientId === me || here.includes(m.clientId)
    || !(isMadeUp(m.name) || lobby.members.some((other) => other.meta?.was === m.clientId && isSamePerson(other.name, m.name)))),
});

/** What the TV says about somebody in the waiting room. */
export const statusOf = (m: LobbyMember, here: readonly string[] | null): string =>
  here && !here.includes(m.clientId) ? (m.ready ? 'Ready, phone asleep' : 'Phone asleep') : m.ready ? 'Ready' : 'Getting ready';

export const Stepper: React.FC<{ value: number; min: number; max: number; label: string; onChange: (n: number) => void }> = ({
  value, min, max, label, onChange,
}) => (
  <span className="pl-stepper" role="group" aria-label={label}>
    <button type="button" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer ${label}`}><Minus size={18} /></button>
    <b aria-live="polite">{value}</b>
    <button type="button" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More ${label}`}><Plus size={18} /></button>
  </span>
);

export function Segment<T extends string | number>({ value, options, label, readOnly, onChange }: {
  value: T; options: readonly { id: T; label: string }[]; label: string; readOnly?: boolean; onChange: (id: T) => void;
}) {
  return (
    <span className="pl-segment" role="group" aria-label={label}>
      {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} disabled={readOnly} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </span>
  );
}

const NameField: React.FC<{ value: string; label: string; maxLength: number; nudge?: string | null; inputRef?: React.Ref<HTMLInputElement>; onChange: (name: string) => void }> = ({
  value, label, maxLength, nudge, inputRef, onChange,
}) => (
  <label className="pl-name" data-nudge={nudge ? '' : undefined}>
    <span>{label}</span>
    <input ref={inputRef} type="text" maxLength={maxLength} autoComplete="off" enterKeyHint="done" placeholder="Your name" value={value} onChange={(e) => onChange(e.target.value)} />
    {nudge ? <em role="alert">{nudge}</em> : value.length >= maxLength && <em>No longer than {maxLength} letters, so that it fits on every screen</em>}
  </label>
);

// ---- Animals ----

export interface Animal { id: string; label: string; emoji: string }

/** Everybody’s animal: the one they picked, or the first one nobody has. `key`: where the room keeps it. */
export function animalsOf<A extends Animal>(members: readonly LobbyMember[], all: readonly A[], key: string): A[] {
  const picked = members.map((m) => all.find((a) => a.id === m.meta?.[key]) ?? null);
  const free = all.filter((a) => !picked.includes(a));
  return picked.map((a) => a ?? free.shift() ?? all[0]);
}

/** The animal a phone shows is its own from the start, or it would change when somebody else picks it. */
export function useOwnAnimal(
  members: readonly LobbyMember[], clientId: string, all: readonly Animal[], key: string,
  updateMember: (patch: { meta: Record<string, string>; uniqueMetaKey: string }, quiet: boolean) => unknown,
) {
  const at = members.findIndex((m) => m.clientId === clientId && !m.meta?.[key]);
  const shown = at < 0 ? null : animalsOf(members, all, key)[at].id;
  useEffect(() => { if (shown) void updateMember({ meta: { [key]: shown }, uniqueMetaKey: key }, true); }, [shown, key, updateMember]);
}

/** `taken`: animals somebody else already has. */
export const AnimalPicker: React.FC<{ animals: readonly Animal[]; members: readonly LobbyMember[]; clientId: string; metaKey: string; onPick: (id: string) => void }> = ({
  animals, members, clientId, metaKey, onPick,
}) => {
  const at = members.findIndex((m) => m.clientId === clientId);
  const value = animalsOf(members, animals, metaKey)[at]?.id;
  const owners = members.filter((m) => m.clientId !== clientId && m.meta?.[metaKey]);
  const taken = new Set(owners.map((m) => m.meta![metaKey]));
  return (
    <section className="pl-picks">
      <h2>Pick your animal</h2>
      <div role="group" aria-label="Pick your animal">
        {animals.map((a) => (
          <button key={a.id} type="button" aria-pressed={a.id === value} aria-label={a.label} disabled={taken.has(a.id)} onClick={() => onPick(a.id)}>{a.emoji}</button>
        ))}
      </div>
      {owners.length > 0 && <p>Taken: {owners.map((m) => `${animals.find((a) => a.id === m.meta![metaKey])?.emoji ?? ''} ${isMadeUp(m.name) ? 'somebody new' : m.name}`).join(', ')}</p>}
    </section>
  );
};

// ---- Waiting room ----

export interface PartyLobbyProps {
  gameType: GameType;
  gameName: string;
  roomId: string;
  lobby: LobbyState;
  clientId: string;
  error: string | null;
  minPlayers: number;
  /** A reason the game cannot start yet, beyond the player count. */
  blockedBy?: string | null;
  /** The device that starts the game has been gone for a while. */
  hostGone?: boolean;
  /** Computer players in this room. */
  bots?: number;
  nameLength?: number;
  lookOf: (member: LobbyMember, index: number) => PartyLook;
  /** A second choice next to the name, such as an animal or a color. */
  pick?: React.ReactNode;
  howTo: readonly HowToCard[];
  /** Something to try while the others join. */
  practice?: React.ReactNode;
  /** Match options, for a host who plays along on this device. */
  options?: React.ReactNode;
  onName: (name: string) => void;
  onReady: (ready: boolean) => void;
  onKick: (clientId: string) => void;
  onStart: () => void;
  /** With a TV: whoever joined first may start the game from their phone. */
  onAskStart?: () => void;
  /** Takes a seat for a device that was only watching when the waiting room opened again. */
  onJoin?: () => void;
  /** Opens the full rules. */
  onRules?: () => void;
  onLeave: () => void;
}

const DOUBLE_TAP_MS = 800;

/** On a phone one thing at a time: first who you are, then how the game works. */
export const PartyLobby: React.FC<PartyLobbyProps> = ({
  gameType, gameName, roomId, lobby, clientId, error, minPlayers, blockedBy: rule, hostGone, bots = 0, nameLength = 14, lookOf, pick, howTo, practice, options,
  onName, onReady, onKick, onStart, onAskStart, onJoin, onRules, onLeave,
}) => {
  const noScreen = lobby.hostAsDisplay && hostGone ? 'The big screen is gone. Open the room there again, or on another screen' : null;
  const blockedBy = rule ?? noScreen;
  const isPhone = useIsPhone();
  const at = lobby.members.findIndex((m) => m.clientId === clientId);
  const me = lobby.members[at];
  const name = me?.name ?? '';
  const unnamed = isMadeUp(name);
  const [step, setStep] = useState<'who' | 'learn'>(() => (unnamed && !savedPlayerName() ? 'who' : 'learn'));
  const [nudge, setNudge] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const isHost = !lobby.hostAsDisplay && lobby.hostClientId === clientId;
  const here = lobby.members.length + bots;
  const missing = minPlayers - here;

  // A phone that has played before brings its name along.
  const greeted = useRef(false);
  useEffect(() => {
    if (!me || greeted.current) return;
    greeted.current = true;
    if (unnamed && savedPlayerName()) onName(savedPlayerName());
  }, [me, unnamed, onName]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  // Whoever waited for the next game is in as soon as the room opens. Whoever was taken out has to ask.
  const [wasIn, setWasIn] = useState(Boolean(me));
  if (me && !wasIn) setWasIn(true);
  const join = useRef(onJoin);
  join.current = onJoin;
  const waiting = !me && !wasIn;
  useEffect(() => { if (waiting) join.current?.(); }, [waiting]);

  // The next button comes up right where the last one was. The second half of a double tap must not press it.
  const lastTap = useRef(0);
  const named = (then: () => void) => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) return;
    lastTap.current = now;
    if (!unnamed) return then();
    setNudge(true);
    setStep('who');
    window.setTimeout(() => field.current?.focus(), 30);
  };
  const both = !isPhone;
  const starts = isHost || Boolean(me?.ready && at === 0 && onAskStart && missing <= 0 && !blockedBy);
  const starter = lobby.hostAsDisplay ? lobby.members[0] : lobby.members.find((m) => m.clientId === lobby.hostClientId);
  const slow = lobby.members.filter((m) => !m.ready && m.clientId !== clientId).map((m) => m.name);
  /** Whoever opened this room is away, so somebody else has their button. */
  const covered = isHost ? lobby.members.find((m) => m.clientId === lobby.standsInFor) : undefined;
  const hint = noScreen ? `${noScreen}.`
    : missing > 0 ? `The game needs ${missing} more ${missing === 1 ? 'player' : 'players'}.`
    : blockedBy ? `${blockedBy}.`
    : covered ? `${covered.name} is away, so you can start the game.`
    : starts ? (slow.length ? `Still getting ready: ${listNames(slow)}` : 'Everyone is ready!')
    : me?.ready ? `${starter?.name ?? 'The host'} starts the game when everybody is here.`
    : 'Tap it when you know how the game works.';
  const nameField = (
    <NameField
      inputRef={field} label="What should we call you?" maxLength={nameLength} nudge={nudge && unnamed ? 'Type your name first' : null}
      value={isMadeUp(name) ? '' : name} onChange={(next) => { onName(next); savePlayerName(next); }}
    />
  );
  const people = (
    <section className="pl-people">
      <h2>{missing > 0 ? `${here} here. ${missing} more to go` : `${here} here`}</h2>
      <ul>
        {lobby.members.map((m, i) => (
          <li key={m.clientId} data-me={m.clientId === clientId || undefined}>
            <LookDot look={lookOf(m, i)} />
            <span>{m.clientId === clientId ? 'You' : m.name}</span>
            <s data-ready={m.ready || undefined}>{m.ready && <Check size={15} strokeWidth={3.5} aria-label="Ready" />}</s>
            {isHost && m.clientId !== clientId && <button type="button" onClick={() => onKick(m.clientId)} aria-label={`Remove ${m.name}`}><UserMinus size={16} /></button>}
          </li>
        ))}
        {bots > 0 && <li><Bot size={18} aria-hidden="true" /> <span>{bots} computer {bots === 1 ? 'player' : 'players'}</span></li>}
      </ul>
    </section>
  );
  const invite = !lobby.hostAsDisplay && (
    <JackboxJoinCard gameType={gameType} roomId={roomId} view={null} qrSize={150} title="Invite your friends"
      subtitle="Scan the code or send the link. Phones, tablets and computers all work." />
  );
  const top = (
    <>
      <header className="pl-top">
        <div><small>{gameName}</small><b>Room {roomId}</b></div>
        {onRules && <HelpButton onClick={onRules} />}
        <button type="button" className="pl-btn is-quiet" onClick={onLeave}><LogOut size={17} /> Leave</button>
      </header>
      {error && <p className="pl-error" role="alert">{error}</p>}
    </>
  );
  if (!me && onJoin) {
    return (
      <div className="pl-root pl-lobby">
        {top}
        <section className="pl-claim">
          <h2>{wasIn ? 'You are not in this game any more' : 'One moment…'}</h2>
          {wasIn && <button type="button" className="pl-btn is-go" onClick={onJoin}>Join again</button>}
        </section>
      </div>
    );
  }
  return (
    <div className="pl-root pl-lobby" data-step={both ? undefined : step}>
      {top}
      <div className="pl-cols">
        {(both || step === 'who') && (
          <div className="pl-col">
            {nameField}
            {pick}
            {both && people}
            {both && isHost && options}
            {both && isHost && invite}
          </div>
        )}
        {(both || step === 'learn') && (
          <div className="pl-col">
            {!both && (
              <button type="button" className="pl-you" onClick={() => setStep('who')}>
                {me && <LookDot look={lookOf(me, at)} />}<b>{name}</b><span><Pencil size={15} aria-hidden="true" /> Change</span>
              </button>
            )}
            <section className="pl-learn">
              <h2>New here? This is how it works</h2>
              <HowToCards cards={howTo} />
              {practice}
            </section>
            {!both && people}
            {!both && isHost && options}
            {(!both || !isHost) && invite}
          </div>
        )}
      </div>
      <footer className="pl-go">
        {!both && step === 'who' ? (
          <button type="button" className="pl-btn is-go" onClick={() => named(() => setStep('learn'))}>That’s me <ArrowRight size={20} /></button>
        ) : isHost ? (
          <button type="button" className="pl-btn is-go" disabled={missing > 0 || Boolean(blockedBy)} onClick={() => named(onStart)}>
            {missing > 0 ? 'Invite friends or add computer players' : `Start with ${here} ${here === 1 ? 'player' : 'players'}`}
          </button>
        ) : starts ? (
          <button type="button" className="pl-btn is-go" onClick={() => named(() => onAskStart?.())}>Everyone’s here: start the game</button>
        ) : (
          <button type="button" className="pl-btn is-go" aria-pressed={Boolean(me?.ready)} onClick={() => named(() => onReady(!me?.ready))}>
            {me?.ready ? <><Check size={20} /> Ready! Waiting for the start</> : 'I’m ready'}
          </button>
        )}
        {(both || step === 'learn') && <p aria-live="polite">{hint}</p>}
      </footer>
    </div>
  );
};

// ---- A phone that opens a running game ----

export interface ClaimSeat { id: string; name: string; look: PartyLook; /** Somebody is playing this seat right now. */ taken: boolean }

export const SeatClaim: React.FC<{ seats: readonly ClaimSeat[]; onClaim: (id: string) => void }> = ({ seats, onClaim }) => {
  const [asked, setAsked] = useState<ClaimSeat | null>(null);
  if (asked) {
    return (
      <section className="pl-claim" role="alertdialog" aria-label={`Are you ${asked.name}?`}>
        <h2>Are you {asked.name}?</h2>
        <p>{asked.taken ? `${asked.name[0].toUpperCase()}${asked.name.slice(1)} is playing on another device right now. It stops there if you go on here.` : `Then you go on where ${asked.name} stopped, with the same secrets.`}</p>
        <div>
          <button type="button" className="pl-btn" onClick={() => setAsked(null)}>No, go back</button>
          <button type="button" className="pl-btn is-go" onClick={() => onClaim(asked.id)}>Yes, that’s me</button>
        </div>
      </section>
    );
  }
  return (
    <section className="pl-claim">
      <h2>The game is on. Who are you?</h2>
      <p>Tap your name to play from this device.</p>
      <ul>
        {seats.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => setAsked(s)}>
              <LookDot look={s.look} /><b>{s.name}</b><small>{s.taken ? 'Playing now' : 'Free'}</small>
            </button>
          </li>
        ))}
      </ul>
      <p>Not on the list? Stay on this page. After this game, the others can tap “Change who plays” to let you in.</p>
    </section>
  );
};

// ---- First screen ----

export interface PartySetupProps {
  gameName: string;
  logo?: React.ReactNode;
  cover: string;
  coverAlt: string;
  tagline: string;
  error: string | null;
  initialCode: string;
  /** Somebody has scanned a code, and this device is on its way into that room. */
  looking?: boolean;
  menu: React.ReactNode;
  nameLength?: number;
  howTo: readonly HowToCard[];
  /** `text` says what this screen turns into. */
  tv: { text: string; button: string; onOpen: () => void };
  onJoin: (code: string, name: string) => void;
  own: { text: string; onHost: (name: string) => void };
  solo: { title: string; options: React.ReactNode; onPlay: (name: string, seed: string) => void };
  children?: React.ReactNode;
}

/** After this long, whoever waits to get into a room may do something else. */
const LOOKING_MS = 7000;

const Looking: React.FC<{ code: string; cover: string; gameName: string; onStop: () => void }> = ({ code, cover, gameName, onStop }) => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), LOOKING_MS);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="pl-root pl-looking">
      <img src={cover} alt="" />
      <h1>{gameName}</h1>
      <p role="status">{slow ? 'This takes longer than usual. Is your phone online?' : <>Getting you into room <b>{code}</b>…</>}</p>
      {slow && <button type="button" className="pl-btn" onClick={onStop}>Type another code</button>}
    </div>
  );
};

/** Who is playing, and on what. */
export const PartySetup: React.FC<PartySetupProps> = ({
  gameName, logo, cover, coverAlt, tagline, error, initialCode, looking, menu, nameLength = 14, howTo, tv, onJoin, own, solo, children,
}) => {
  const isPhone = useIsPhone();
  const [name, setName] = useState(savedPlayerName);
  const [code, setCode] = useState(initialCode);
  const [seed, setSeed] = useState('');
  const [stopped, setStopped] = useState(false);
  const keep = () => savePlayerName(name);
  if (looking && initialCode && !stopped) return <Looking code={initialCode} cover={cover} gameName={gameName} onStop={() => setStopped(true)} />;
  return (
    <div className="pl-root pl-setup" data-phone={isPhone || undefined}>
      <header className="pl-top"><b>{logo ?? gameName}</b>{menu}</header>
      <div className="pl-hero">
        <img src={cover} alt={coverAlt} />
        <div>
          <h1>{gameName}</h1>
          <p>{tagline}</p>
          <NameField label="Your name" maxLength={nameLength} value={name} onChange={setName} />
        </div>
      </div>
      {error && <p className="pl-error" role="alert">{error}</p>}
      <div className="pl-modes">
        <section data-mode="tv">
          <h2><Tv size={21} aria-hidden="true" /> TV and phones</h2>
          <p>{tv.text}</p>
          <button type="button" className="pl-btn is-go" onClick={tv.onOpen}>{tv.button}</button>
        </section>
        <section data-mode="join">
          <h2><Smartphone size={21} aria-hidden="true" /> Join a room</h2>
          <p>Type the code from the TV or from a friend.</p>
          <form onSubmit={(e) => { e.preventDefault(); keep(); onJoin(code, name); }}>
            <input type="text" maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="Code" aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button type="submit" className="pl-btn is-go" disabled={!code.trim()}>Join</button>
          </form>
        </section>
        <section data-mode="own">
          <h2><Users size={21} aria-hidden="true" /> No TV</h2>
          <p>{own.text}</p>
          <button type="button" className="pl-btn is-go" onClick={() => { keep(); own.onHost(name); }}>Host from this device</button>
        </section>
        <section data-mode="solo">
          <h2><Bot size={21} aria-hidden="true" /> {solo.title}</h2>
          {solo.options}
          <details><summary>Replay a seed</summary><SeedInputRow value={seed} onChange={setSeed} /></details>
          <button type="button" className="pl-btn is-go" onClick={() => { keep(); solo.onPlay(name, seed); }}>Play now</button>
        </section>
      </div>
      {children}
      <section className="pl-setup-howto">
        <h2>How to play</h2>
        <HowToCards cards={howTo} />
      </section>
    </div>
  );
};
