import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, Gamepad2, Lock, MessageCircle, Moon, ScrollText, Tv, Users, VenetianMask } from 'lucide-react';
import { AWAY_NOW, BackAgain, TapSaved } from '../../hub/BackAgain';
import { buzz, CoachTip, NowBar, useBackToTurn, useFreshScreen, useMatchMemory, useSavedFlag, type FirstTimeTips } from '../../hub/partyCoach';
import { HoldToSee } from '../../hub/partyHold';
import { PartyDialog } from '../../hub/PartyDialog';
import { DEAL_S } from '../../hub/partySound';
import { listNames, offlineNow } from '../../hub/words';
import { BOTC_ASSETS } from './assets';
import { boardOf } from './board';
import { Question, type Move } from './Choose';
import { DayActions, Deed, VotePanel } from './DayActions';
import { dayEnds, lookUpText, nightEnds, nowFor, whileAway, type Now } from './now';
import { PersonDetail, TownList, TownTalk, useNotes, VotesToday } from './People';
import { animalOf, CharacterList, Soul } from './pieces';
import { byDay, claimedBy, COVER, Letter, RoleCard, SecretShelf, TeamCounts, tonight } from './Secrets';
import { byId, displayAlive, isNightPhase, isTraveller, shownAlignment } from './scriptCore';
import { HURRY_MS, takeBack } from './run';
import { answerEarly, answerPrompt, dayOpen, hurryVote, listeners, nominationBlock, nomineeBlock, scriptNominate, scriptReady, stillChoosing, whisperBlock } from './scriptEngine';
import { isOpening, isScene, recapOf, type Story } from './story';
import { PhoneScene, WhoWasWho } from './StoryScenes';
import { talkIdeas } from './talk';
import { TownBoard } from './TownBoard';
import { TownTruth } from './EndStory';
import type { BotcGameState, PlayerState, PromptAnswer, PublicSpeechEntry, Whisper } from './types';
import { WhisperBox, whisperKey, WhispersToday, whispersTo } from './Whispers';

export interface TownTableProps {
  state: BotcGameState;
  story: Story;
  me: PlayerState;
  isPhone: boolean;
  /** Other people play along on their own screens, so secrets stay covered. */
  phones: boolean;
  /** A TV in the room shows the town and the scenes. */
  beside: boolean;
  tips: FirstTimeTips;
  away: ReadonlySet<string>;
  /** What somebody is telling the town right now */
  speech: PublicSpeechEntry | null;
  /** The secret message that is on its way right now */
  whisper: Whisper | null;
  /** Seconds until night falls, while everybody is done talking */
  lastCall: number | null;
  /** Seconds the last voters have left, once somebody wants to go on */
  hurry: number | null;
  /** Seconds until the sun rises, once most people have read their message */
  sunrise: number | null;
  /** What the TV says to somebody everybody has been waiting for */
  nudge: string | null;
  menu: React.ReactNode;
  connected: boolean;
  /** The last tap has not reached the others yet. */
  unsent: boolean;
  error: React.ReactNode;
  onMove: Move;
  onLog: () => void;
  /** Somebody the game waits for has put their phone away. */
  asleep: string | null;
  onMissing: () => void;
  /** The town has waited for the last votes for a good while. */
  waited: boolean;
  /** Buttons under the final result */
  final: React.ReactNode;
}

const TalkIdeas: React.FC<{ state: BotcGameState; me: PlayerState }> = ({ state, me }) => {
  // Everybody starts somewhere else, or the whole sofa would read out the same sentence.
  const [at, setAt] = useState(state.day * 5 + me.seatIndex * 3);
  const ideas = talkIdeas(state, me);
  return (
    <section className="ct-talk">
      <h3><MessageCircle size={18} aria-hidden="true" /> Not sure what to say? Try this</h3>
      <p aria-live="polite">“{ideas[at % ideas.length]}”</p>
      <button type="button" className="ct-soft" onClick={() => setAt(at + 1)}>Another one</button>
    </section>
  );
};

/** For whoever was in the kitchen, or looking at the wrong screen: the last thing that happened. */
const JustNow: React.FC<{ state: BotcGameState; story: Story; meId: string; onLog: () => void }> = ({ state, story, meId, onLog }) => {
  const told = (state.story ?? []).filter((e) => e.id < story.untold);
  const last = told.map((e) => ({ id: e.id, text: recapOf(e, state, meId, told) })).filter((l) => l.text).at(-1);
  if (!last) return null;
  return (
    <button key={last.id} type="button" className="ct-just" onClick={onLog} aria-label={`Just now: ${last.text} Show everything so far.`}>
      <ScrollText size={18} aria-hidden="true" /><span><small>Just now</small>{last.text}</span><em>More</em>
    </button>
  );
};

/** The first evening, next to a TV: this is you up there. And when the TV deals your card, it lands right here. */
const FirstEvening: React.FC<{ state: BotcGameState; me: PlayerState; step: string }> = ({ state, me, step }) => {
  const n = state.players.length;
  const at = state.players.findIndex((p) => p.id === me.id);
  const [left, right] = [state.players[(at + n - 1) % n], state.players[(at + 1) % n]];
  useEffect(() => {
    if (step !== 'deal') return;
    const timer = window.setTimeout(() => buzz([18, 40, 26]), 1150 + at * DEAL_S * 1000);
    return () => window.clearTimeout(timer);
  }, [step, at]);
  return (
    <section className="ct-first" key={step} style={{ '--i': at } as React.CSSProperties}>
      {step === 'gather' ? (
        <>
          <p className="ct-soon" aria-hidden="true">Everybody is coming to town. Which one are you?</p>
          <i className="ct-self" aria-hidden="true">{animalOf(me)}</i>
          <h2>This is you!</h2>
          <p>You sit between {animalOf(left)} {left.name} and {animalOf(right)} {right.name}. They are your neighbors.</p>
        </>
      ) : (
        <>
          <p className="ct-soon" aria-hidden="true">Your card is on its way…</p>
          <span className="ct-mine">{COVER}</span>
          <h2>Your secret character</h2>
          <p>You may look at it in a moment.</p>
        </>
      )}
    </section>
  );
};

/** Looks the same for everybody, whatever they are. */
const Asleep: React.FC<{ state: BotcGameState }> = ({ state }) => (
  <section className="ct-asleep">
    <img src={BOTC_ASSETS.cover} alt="" />
    <p>{!state.v2!.ready
      ? 'Soon you get a secret character. Hold your phone so that nobody else can see it.'
      : state.day === 1
      ? 'What will you tell the others in the morning? The truth, or a good story?'
      : ['Who was too quiet today? And who talked too much?', 'Think about it: whose story does not fit?', 'Whom would the Demon want to get rid of tonight?'][state.day % 3]}</p>
    <TeamCounts state={state} usual />
  </section>
);

type Tab = 'play' | 'secrets' | 'town' | 'characters';

const TABS: readonly { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'play', label: 'Play', icon: <Gamepad2 size={21} aria-hidden="true" /> },
  { id: 'secrets', label: 'Secrets', icon: <Lock size={21} aria-hidden="true" /> },
  { id: 'town', label: 'Town', icon: <Users size={21} aria-hidden="true" /> },
  { id: 'characters', label: 'Characters', icon: <VenetianMask size={21} aria-hidden="true" /> },
];

/** What the list of the town may show. While the end is being told, that is the game before it, on every screen. */
export const whatTownKnows = (story: Pick<Story, 'busy' | 'event' | 'before'>, shown: BotcGameState): BotcGameState =>
  story.busy && story.event?.kind === 'victory' ? story.before : shown;

/** `night` is the last one whose message was put away. */
const FRESH_MIND = { seen: false, done: false, night: 0, read: [] as readonly string[] };

/** A player’s own screen. */
export const TownTable: React.FC<TownTableProps> = ({
  state, story, me, isPhone, phones, beside, tips, away, speech, whisper, lastCall, hurry, sunrise, nudge, menu, connected, unsent, error, onMove, onLog, asleep, onMissing, waited, final,
}) => {
  const [tab, setTab] = useState<Tab>('play');
  const [showHere, setShowHere] = useSavedFlag('bgh.blood-on-the-clocktower.sceneHere', false);
  /** How far this player has got with their own card, and which secret answers they have put away */
  const [mind, setMind] = useMatchMemory('bgh.clocktower.mind', `${state.seed}-${me.id}`, FRESH_MIND);
  const [open, setOpen] = useState<string | null>(null);
  const [whisperTo, setWhisperTo] = useState<{ id: string } | null>(null);
  const [notes, writeNote] = useNotes(`${state.seed}-${me.id}`);
  /** Somebody else was faster: the vote that is going on is not the one this player wanted. */
  const [beaten, setBeaten] = useState<string | null>(null);
  useBackToTurn(() => { setTab('play'); setOpen(null); });
  const { event, busy } = story;
  const elsewhere = beside && !showHere;
  // While the TV is still telling it, this screen gives nothing away.
  const shown = busy && elsewhere ? story.before : story.shown;
  /** The same for the list of the town: the end turns the cards over one by one, the Demon last. */
  const known = whatTownKnows(story, shown);
  const over = state.phase === 'game_over' && (!busy || event?.kind === 'victory');
  const night = isNightPhase(state);
  const secret = phones;

  const asked = state.v2!.prompt?.to === me.id ? state.v2!.prompt : null;
  const early = state.v2!.early?.[me.id];
  const slept = mind.night < state.day;
  const letter = !busy && !over && !night && !asked ? (slept ? tonight : byDay)(state, me).filter((n) => !mind.read.includes(n.id)) : [];
  const dealing = !state.v2!.ready;
  const briefing = !busy && !dealing && night && state.day === 1 && !mind.done;

  const ending = nightEnds(state, me.id, sunrise) ?? dayEnds(state, away, lastCall);
  let now: Now = nowFor(state, story, me.id, phones);
  const opening = isOpening(story);
  const look = busy && elsewhere && Boolean(event) && (event!.kind !== 'dusk' || opening);
  if (look) now = { mine: false, title: 'Look at the TV!', text: lookUpText(story, me.id) };
  else if (busy || dealing) { /* The story has the word. */ }
  else if (briefing) now = { mine: true, title: 'Who are you?', text: secret ? 'Only you may know. Make sure that nobody sees your screen.' : 'The others don’t know it.' };
  else if (letter.length) now = { mine: true, title: slept ? 'A message from last night' : 'A secret answer for you', text: secret ? 'Read it when nobody is looking.' : undefined };
  else if (ending) now = { mine: false, ...ending };
  else if (nudge && !now.mine) now = { ...now, text: nudge };
  if (hurry && !busy) now = now.mine ? { ...now, title: `${now.title} ${hurry}` } : { ...now, text: `${(now.text ?? '').replace(/\.$/, '…')} ${hurry}` };
  if (me.sub && !over) now = AWAY_NOW;
  if (!connected) now = { mine: false, ...offlineNow(unsent) };

  // Every new step starts at the top, whatever was scrolled down before it.
  const beat = `${state.day}-${state.phase}-${asked?.id ?? ''}-${briefing}-${Boolean(early && !early.answer)}-${letter[0]?.id ?? ''}`;
  useEffect(() => { if (isPhone) window.scrollTo({ top: 0 }); }, [beat, tab, isPhone]);
  const fresh = useFreshScreen(`${beat}-${busy}`);

  const answer = (a: PromptAnswer) => {
    if (asked) { const { id } = asked; onMove((s) => answerPrompt(s, id, a), (_, s) => s.v2?.prompt?.id === id); }
    else onMove((s) => answerEarly(s, me.id, a), (_, s) => Boolean(s.v2?.early?.[me.id]));
  };
  const speaker = !busy ? speech?.playerId ?? null : null;
  const view = busy && elsewhere ? boardOf(story.before, null, me.id) : boardOf(state, story, me.id, speaker);
  const board = <TownBoard board={view} meId={me.id} away={away} speech={busy ? null : speech} whisper={busy ? null : whisper} onInspect={setOpen} />;
  const whispers = over ? [] : whispersTo(state, me.id).filter((w) => !mind.read.includes(whisperKey(w)));
  const heard = (w: Whisper) => setMind({ ...mind, read: [...mind.read, whisperKey(w)] });
  const slowOnes = !busy && waited && state.phase === 'day_voting' && state.nomination?.counted === undefined ? stillChoosing(state).filter((p) => p.id !== me.id) : [];

  let body: React.ReactNode;
  /** The town itself has something to show right now. */
  let boardFits = false;
  /** Nothing else is going on, so this player can do what they like. */
  let free = false;
  if (me.sub && !over) {
    body = (
      <BackAgain onBack={() => onMove((s) => takeBack(s, me.id), () => true)}>
        The computer has chosen and voted in your place, so that the others could go on. {whileAway(shown, me).join(' ')}
      </BackAgain>
    );
  } else if (over && (!busy || !elsewhere)) {
    body = (
      <>
        <WhoWasWho story={story} state={state} meId={me.id}>{final}</WhoWasWho>
        {!busy && <TownTruth state={state} />}
      </>
    );
  } else if (story.held) body = <TapSaved />;
  else if (busy && event) {
    if (event.kind === 'dusk' && !opening) body = <Asleep state={state} />;
    else if (elsewhere && opening) body = <FirstEvening state={state} me={me} step={story.step} />;
    else if (elsewhere) {
      body = (
        <>
          <p className="ct-fine">Your phone wakes up when it is your turn.</p>
          <button type="button" className="ct-soft" onClick={() => setShowHere(true)}><Eye size={18} aria-hidden="true" /> Can’t see the TV? Show it here</button>
        </>
      );
    } else if (isPhone && isScene(event.kind) && !state.brisk) body = <PhoneScene story={story} state={state} meId={me.id} phones={phones} />;
    else boardFits = true;
  } else if (briefing) {
    const role = <RoleCard state={state} me={me} />;
    const seen = !secret || mind.seen;
    body = (
      <>
        {secret ? <HoldToSee big cover={COVER} label="Hold to see who you are" onSeen={() => setMind({ ...mind, seen: true })}>{role}</HoldToSee> : role}
        {seen ? <button type="button" className="ct-go" onClick={() => setMind({ ...mind, seen: true, done: true })}>I know who I am</button> : !tips.isNew('card') && <p className="ct-next">Hold the button to turn your card over.</p>}
        {secret
          ? <CoachTip tips={tips} id="card" title="Your secret card">It shows as long as your finger stays on the button. You find it again later under “Secrets”.</CoachTip>
          : <CoachTip tips={tips} id="goal" title="What it is all about">One of you is the Demon. By night it kills, by day everybody talks and votes on whom to execute. {shownAlignment(me) === 'evil' ? 'You are evil: nobody may find out, and you win when only two are left alive.' : 'You are good: find the Demon before it is too late.'}</CoachTip>}
      </>
    );
  } else if (night) {
    if (dealing) body = <Asleep state={state} />;
    else if (asked) body = <Question key={asked.id} state={state} prompt={asked} meId={me.id} secret={secret} onAnswer={answer} />;
    else if (early && !early.answer) {
      body = (
        <>
          <Question key={`e${state.day}`} state={state} prompt={early.prompt} meId={me.id} secret={secret} onAnswer={answer} />
          {secret && <CoachTip tips={tips} id="night" title="Why does everybody tap a name?">So that nobody can tell who has something to do at night. Your task is under the button. Some only guess, others kill…</CoachTip>}
        </>
      );
    } else if (state.phase === 'night_info' && !me.nightReady) {
      body = <Letter key={state.day} state={state} me={me} notes={tonight(state, me)} open={!secret} label={secret ? 'Put it away' : 'Let the sun rise'} onPutAway={() => { setMind({ ...mind, night: state.day }); onMove((s) => scriptReady(s, me.id), (_, s) => s.phase === 'night_info'); }} />;
    } else body = <Asleep state={state} />;
  } else if (asked) body = <Question key={asked.id} state={state} prompt={asked} meId={me.id} secret={secret && !asked.public} onAnswer={answer} />;
  else if (letter.length) body = <Letter key={letter[0].id} state={state} me={me} notes={letter} open={!secret} label="Put it away" onPutAway={() => setMind({ ...mind, night: state.day, read: [...mind.read, ...letter.map((n) => n.id)] })} />;
  else {
    boardFits = true;
    if (state.phase === 'day_voting' && state.nomination) {
      body = (
        <VotePanel
          state={state} me={me} tips={tips} onMove={onMove}
          urgent={(
            <>
              {beaten === `${state.day}-${state.nomination.nomineeId}` && me.alive && (
                <p className="ct-warn">{byId(state, state.nomination.nominatorId)?.name ?? 'The Storyteller'} was faster than you. After this vote you can still nominate somebody.</p>
              )}
              {slowOnes.length > 0 && !state.nomination.hurry && (
                <Deed
                  icon="⏳" label="Don’t wait any longer" note={`${listNames(slowOnes.map((p) => p.name))} ${slowOnes.length > 1 ? 'get' : 'gets'} ${HURRY_MS / 1000} more seconds`}
                  onClick={() => { buzz(12); onMove((s) => hurryVote(s, me.id), (_, s) => s.phase === 'day_voting'); }}
                />
              )}
              {asleep && <button type="button" className="ct-soft" onClick={onMissing}><Moon size={18} aria-hidden="true" /> {asleep}</button>}
            </>
          )}
        >
          <WhisperBox state={state} me={me} unread={whispers} secret={secret} onRead={heard} />
          {phones && <TalkIdeas key="vote" state={state} me={me} />}
        </VotePanel>
      );
    } else free = true;
  }
  // It stays there while the town votes: whoever was choosing a name or typing goes on where they were.
  const mayAct = !over && !night && !dealing && !me.sub;
  const actions = mayAct && (
    <div className="ct-do" hidden={!free}>
      <DayActions
        key={state.day} state={state} me={me} tips={tips} phones={phones} away={away} onMove={onMove} paused={!free} onBeaten={() => setBeaten(`${state.day}-${state.nomination?.nomineeId}`)}
        whispers={whispers} onHeard={heard} whisperTo={whisperTo}
        lately={isPhone && <JustNow state={state} story={story} meId={me.id} onLog={onLog} />}
      >
        {asleep && <button type="button" className="ct-soft" onClick={onMissing}><Moon size={18} aria-hidden="true" /> {asleep}</button>}
        {phones && <TalkIdeas key="talk" state={state} me={me} />}
      </DayActions>
    </div>
  );
  if (asleep && night && !busy && !now.mine) body = <>{body}<button type="button" className="ct-soft" onClick={onMissing}><Moon size={18} aria-hidden="true" /> {asleep}</button></>;

  const list = <TownList state={known} meId={me.id} away={away} notes={notes} onOpen={setOpen} />;
  const characters = <CharacterList scriptId={state.scriptId} guests={state.players.filter(isTraveller).map((p) => p.roleId)} said={(c) => claimedBy(shown, c, me.id)} />;
  const shelf = <SecretShelf state={state} me={me} covered={secret && !over} oneByOne={isPhone} />;
  const alive = displayAlive(shown, byId(shown, me.id) ?? me);
  const bar = (
    <header className="ct-bar">
      <Soul player={me} dead={!alive} />
      {!alive && !over && <em>Dead</em>}
      {menu}
    </header>
  );
  const nowBar = <NowBar mine={now.mine} look={look} title={now.title} text={now.text} beat={beat} silent={night} />;
  const opened = byId(known, open);
  const detail = opened && (
    <PartyDialog title={opened.id === me.id ? 'You' : `${animalOf(opened)} ${opened.name}`} onClose={() => setOpen(null)} className="ct-pop">
      <PersonDetail state={known} player={opened} meId={me.id} note={notes[opened.id]} onNote={(patch) => writeNote(opened.id, patch)}>
        {!busy && dayOpen(state) && opened.id !== me.id && me.alive && !isTraveller(opened) && (
          <Deed
            icon="👉" label={`Nominate ${opened.name}`} note="Then everybody votes" off={nominationBlock(state, me) ?? nomineeBlock(state, opened)}
            onClick={() => { onMove((s) => scriptNominate(s, me.id, opened.id)); setOpen(null); setTab('play'); }}
          />
        )}
        {phones && mayAct && free && listeners(state, me.id).some((p) => p.id === opened.id) && (
          <Deed icon="🤫" label={`Whisper to ${opened.name}`} note="Only they can read it" off={whisperBlock(state, me.id)} onClick={() => { setWhisperTo({ id: opened.id }); setOpen(null); setTab('play'); }} />
        )}
      </PersonDetail>
    </PartyDialog>
  );

  if (!isPhone) {
    return (
      <div className="ct-root ct-desk" data-over={over || undefined} data-night={(isNightPhase(shown) && !opening) || undefined}>
        {bar}
        {error}
        <main>
          <div className="ct-desk-left">
            {over ? body : board}
          </div>
          <div className="ct-desk-right">
            {nowBar}
            {!over && body && <div className="ct-do">{body}</div>}
            {actions}
            {over && <div className="ct-overboard">{board}</div>}
            {!briefing && !dealing && !over && shelf}
            {!over && !night && <div className="ct-feed"><VotesToday state={shown} meId={me.id} /><WhispersToday state={shown} meId={me.id} /><TownTalk state={shown} meId={me.id} most={12} /></div>}
            {!over && <details className="ct-more"><summary>Everybody in town</summary>{list}</details>}
            {!over && <details className="ct-more"><summary>All characters</summary>{characters}</details>}
          </div>
        </main>
        {detail}
      </div>
    );
  }

  const at = briefing ? 'play' : tab;
  return (
    <div className="ct-root ct-phone" data-tab={at} data-bare={briefing || undefined} data-night={(isNightPhase(shown) && !opening) || undefined}>
      {bar}
      <div className="ct-nowwrap">
        {nowBar}
        {now.mine && at !== 'play' && <button type="button" className="ct-go" onClick={() => setTab('play')}>Go to your turn <ArrowRight size={20} aria-hidden="true" /></button>}
      </div>
      {error}
      {/* It stays there while another tab is open, or a name somebody has just picked would be forgotten. */}
      <main hidden={at !== 'play'} {...fresh}>
        {boardFits && !elsewhere && board}
        {body && <div className="ct-do">{body}</div>}
        {actions}
        {beside && showHere && <button type="button" className="ct-soft" onClick={() => setShowHere(false)}><Tv size={18} aria-hidden="true" /> I can see the TV now</button>}
      </main>
      {at !== 'play' && (
        <main>
          {at === 'secrets' && (dealing ? <p>The characters are being dealt out.</p> : shelf)}
          {at === 'town' && <>{list}<VotesToday state={shown} meId={me.id} /><WhispersToday state={shown} meId={me.id} />{shown.speeches.length > 0 && <TownTalk state={shown} meId={me.id} most={20} />}</>}
          {at === 'characters' && <><TeamCounts state={state} usual />{characters}</>}
        </main>
      )}
      {!briefing && (
        <nav className="ct-tabs" aria-label="Screens">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={at === t.id ? 'page' : undefined} data-call={(t.id === 'play' && at !== 'play' && (now.mine || (!night && whispers.length > 0))) || undefined} onClick={() => setTab(t.id)}>
              {t.icon}{t.label}
            </button>
          ))}
        </nav>
      )}
      {detail}
    </div>
  );
};
