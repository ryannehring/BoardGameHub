import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, Gamepad2, Lock, Map as MapIcon, MessageCircle, Moon, ScrollText, Tv, Users } from 'lucide-react';
import { AWAY_NOW, BackAgain, TapSaved } from '../../hub/BackAgain';
import { buzz, NowBar, useBackToTurn, useFreshScreen, useSavedFlag, type FirstTimeTips } from '../../hub/partyCoach';
import { offlineNow } from '../../hub/words';
import { takeBack } from './ai';
import { CrewActions, type Move } from './CrewActions';
import { Claims, CrewList, GESTURES, jobOf, NextStop, Rounds, Voyage, type Considered, type Said } from './CrewBoard';
import { getActiveActors, getPlayer } from './engine';
import { ChartStage, laneOf, SAIL_MS } from './KrakenTv';
import { isHush, lookUpText, nowFor, type Now } from './now';
import { Guns, Mate } from './pieces';
import { SealedLetter, SecretShelf, type useLetters } from './Secrets';
import { FinalBoard, PhoneScene } from './StoryScenes';
import { isScene, recapOf, type Story } from './story';
import { talkIdeas, whatComputersSay } from './talk';
import type { FeedTheKrakenState, MapNode, PlayerState } from './types';
import { VoyageTruth } from './EndStory';
import { VoyageBoard } from './VoyageBoard';

export interface CrewTableProps {
  state: FeedTheKrakenState;
  story: Story;
  me: PlayerState;
  isPhone: boolean;
  /** There are other people's devices in this game, so secrets stay covered. */
  phones: boolean;
  /** A TV in the room shows the chart and the scenes. */
  beside: boolean;
  tips: FirstTimeTips;
  away: ReadonlySet<string>;
  letters: ReturnType<typeof useLetters>;
  /** How many people have had their tap in a ritual. */
  taps: { done: number; of: number };
  considered: Considered | null;
  turning: boolean;
  said: Said;
  zoom: number;
  /** The scene pop-ups are off, so their words go on the chart. */
  captions: boolean;
  menu: React.ReactNode;
  connected: boolean;
  /** The last tap has not reached the others yet. */
  unsent: boolean;
  error: React.ReactNode;
  onMove: Move;
  onConsider?: (lieutenantId: string | null, navigatorId: string | null) => void;
  onWheel?: (held: boolean) => void;
  /** Shows a face next to this player's name on the TV. */
  onReact?: (gesture: number) => void;
  onInspect: (node: MapNode) => void;
  onLog: () => void;
  /** Somebody the game waits for has put their phone away. */
  asleep: string | null;
  onMissing: () => void;
  /** Buttons under the final result. */
  final: React.ReactNode;
}

// ---- Something to do while you wait ----

/** Faces for everyone who has to wait, or may not talk. They pop up on the TV. */
const Gestures: React.FC<{ onSend: (gesture: number) => void }> = ({ onSend }) => {
  const [sent, setSent] = useState<number | null>(null);
  useEffect(() => {
    if (sent === null) return;
    const timer = window.setTimeout(() => setSent(null), 1500);
    return () => window.clearTimeout(timer);
  }, [sent]);
  return (
    <section className="ftk-gestures">
      <h3>{sent === null ? 'Show it on the TV' : 'Look, there it is!'}</h3>
      <div role="group" aria-label="Show a face on the TV">
        {GESTURES.map(([face, label], i) => (
          <button key={face} type="button" aria-label={label} disabled={sent !== null} data-sent={sent === i || undefined} onClick={() => { setSent(i); buzz(12); onSend(i); }}>{face}</button>
        ))}
      </div>
    </section>
  );
};

const TalkIdeas: React.FC<{ state: FeedTheKrakenState; me: PlayerState }> = ({ state, me }) => {
  const [at, setAt] = useState(0);
  const ideas = talkIdeas(state, me);
  return (
    <section className="ftk-talk">
      <h3><MessageCircle size={18} aria-hidden="true" /> Not sure what to say? Try this</h3>
      <p aria-live="polite">“{ideas[at % ideas.length]}”</p>
      <button type="button" className="ftk-soft" onClick={() => setAt(at + 1)}>Another one</button>
    </section>
  );
};

/** For whoever was in the kitchen, or looking at the wrong screen. */
const JustNow: React.FC<{ state: FeedTheKrakenState; story: Story; meId: string; onLog: () => void }> = ({ state, story, meId, onLog }) => {
  const told = (state.story ?? []).filter((e) => e.id < story.untold && e.round >= state.round - 1);
  const lines = told.flatMap((e) => { const text = recapOf(e, state, meId); return text ? [{ id: e.id, text }] : []; }).slice(-3).reverse();
  if (!lines.length) return null;
  return (
    <section className="ftk-just">
      <h3><ScrollText size={18} aria-hidden="true" /> Just now</h3>
      <ul>{lines.map((l) => <li key={l.id}>{l.text}</li>)}</ul>
      <button type="button" className="ftk-soft" onClick={onLog}>Everything so far</button>
    </section>
  );
};

type Tab = 'play' | 'secrets' | 'chart' | 'crew';

const TABS: readonly { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'play', label: 'Play', icon: <Gamepad2 size={21} aria-hidden="true" /> },
  { id: 'secrets', label: 'Secrets', icon: <Lock size={21} aria-hidden="true" /> },
  { id: 'chart', label: 'Chart', icon: <MapIcon size={21} aria-hidden="true" /> },
  { id: 'crew', label: 'Crew', icon: <Users size={21} aria-hidden="true" /> },
];

/** A player's own screen. */
export const CrewTable: React.FC<CrewTableProps> = ({
  state, story, me, isPhone, phones, beside, tips, away, letters, taps, considered, turning, said, zoom, captions, menu, connected, unsent, error,
  onMove, onConsider, onWheel, onReact, onInspect, onLog, asleep, onMissing, final,
}) => {
  const [tab, setTab] = useState<Tab>('play');
  const [showHere, setShowHere] = useSavedFlag('bgh.feed-the-kraken.sceneHere', false);
  const { event, busy } = story;
  const elsewhere = beside && !showHere;
  // While the TV is still telling it, this screen gives nothing away.
  const shown = busy && elsewhere ? story.before : story.shown;
  const over = state.phase === 'game_over' && (!busy || event?.kind === 'victory');
  const mine = !busy && !me.sub && getActiveActors(state).includes(me.id);
  /** Said out loud. In a ritual it would point out the cult leader. */
  const myTurn = mine && !state.phase.startsWith('ritual_');
  // A leader has chosen in secret, and nothing on any phone may move at that moment.
  const quiet = isHush(story, phones);
  const at = quiet ? story.shown : state;
  const ritual = at.phase.startsWith('ritual_');
  // The newest state already knows who has just joined the cult. The secrets wait until this screen has told it.
  const told = busy ? { ...story.before, guesses: state.guesses } : state;
  // A letter stays under the finger that holds it, whatever else begins. Once read, it makes room for the next event.
  const [gripped, setGripped] = useState(false);
  const first = letters.waiting[0];
  const wasRead = Boolean(first && letters.isRead(first.id));
  const letter = gripped || ((!busy || quiet) && !over) ? first : undefined;
  const { putAway } = letters;
  const done = first && wasRead && busy && !quiet && !gripped ? first.id : null;
  useEffect(() => { if (done) putAway(done); }, [done, putAway]);
  useBackToTurn(() => setTab('play'));
  /** Nothing but the secret role: the other screens can wait. */
  const briefing = state.phase === 'role_briefing' && !me.briefingConfirmed;

  let now: Now = nowFor(state, story, me.id, phones);
  const look = busy && elsewhere && Boolean(event) && !event!.kind.startsWith('ritual_') && !me.sub && connected;
  if (look) now = { mine: false, title: 'Look at the TV!', text: lookUpText(story) };
  if (letter) now = { mine: true, title: 'A secret letter for you', text: myTurn ? 'Read it first. Then it is your turn.' : phones ? 'Read it when nobody is looking.' : undefined };
  if (me.sub && !over) now = AWAY_NOW;
  if (!connected) now = { mine: false, ...offlineNow(unsent) };

  // Every new step starts at the top, whatever was scrolled down before it.
  const beat = `${at.phase}-${at.round}-${letter?.id ?? ''}-${myTurn}`;
  useEffect(() => { if (isPhone) window.scrollTo({ top: 0 }); }, [beat, tab, isPhone]);
  const fresh = useFreshScreen(`${beat}-${busy && !quiet}`);

  const actions = (s: FeedTheKrakenState, ended = false) => (
    <CrewActions state={s} me={getPlayer(s, me.id) ?? me} phones={phones} tv={beside} ended={ended} taps={taps} tips={tips} onMove={onMove} onConsider={onConsider} onWheel={onWheel} />
  );
  // A ritual has to look the same on every phone, so nobody waves then.
  const gestures = beside && onReact && !ritual && state.phase !== 'role_briefing' && <Gestures onSend={onReact} />;
  const claims = !busy && !mine ? whatComputersSay(state) : [];
  // A captain who was looking at the TV, or away for a moment, has to know what they are choosing after.
  const sailed = (state.story ?? []).filter((e) => e.kind === 'course' && e.round === state.round - 1).at(-1);
  const last = sailed && recapOf(sailed, state, me.id);
  let body: React.ReactNode;
  if (me.sub && !over) {
    body = (
      <BackAgain onBack={() => onMove((s) => takeBack(s, me.id), () => true)}>
        The computer has voted and steered in your place, so that the others could go on.
      </BackAgain>
    );
  } else if (over && (!busy || !elsewhere)) {
    body = (
      <>
        <FinalBoard story={story} state={state} meId={me.id}>{final}</FinalBoard>
        {!busy && isPhone && gestures}
        {!busy && <VoyageTruth state={state} meId={me.id} />}
      </>
    );
  } else if (letter) {
    body = (
      <SealedLetter
        key={letter.id} letter={letter} open={!phones} read={wasRead} next={myTurn ? 'Put it away. It’s your turn' : undefined}
        onRead={() => letters.markRead(letter.id)} onHold={setGripped} onPutAway={() => putAway(letter.id)}
      />
    );
  } else if (quiet) body = actions({ ...at, guesses: state.guesses }, true); // Everyone keeps looking down until the TV says so.
  else if (story.held) body = <TapSaved />;
  else if (busy && event) {
    if (elsewhere && event.kind !== 'ritual_begins') {
      body = (
        <>
          <p className="ftk-fine">Your phone wakes up when it is your turn.</p>
          {gestures}
          <button type="button" className="ftk-soft" onClick={() => setShowHere(true)}><Eye size={18} aria-hidden="true" /> Can’t see the TV? Show it here</button>
        </>
      );
    } else if (isPhone && (isScene(event.kind) || event.kind === 'course')) body = <PhoneScene story={story} state={state} meId={me.id} phones={phones} />;
  } else {
    const waits = !mine && !ritual && state.phase !== 'role_briefing';
    body = (
      <>
        {me.silenced && !me.overboard && <p className="ftk-mute">🤐 You may not talk any more. You can still vote and steer, wave your arms and make faces.</p>}
        {mine && state.phase === 'appoint_team' && last && <p className="ftk-lastround"><ScrollText size={18} aria-hidden="true" /> <span>Last round: {last}</span></p>}
        {actions(state)}
        {isPhone && claims.length > 0 && <Claims state={state} claims={claims} />}
        {asleep && !ritual && <button type="button" className="ftk-soft" onClick={onMissing}><Moon size={18} aria-hidden="true" /> {asleep}</button>}
        {waits && gestures}
        {waits && phones && !me.overboard && !me.silenced && <TalkIdeas key={`${me.id}-${state.phase}`} state={state} me={me} />}
        {waits && isPhone && <JustNow state={state} story={story} meId={me.id} onLog={onLog} />}
      </>
    );
  }

  const job = me.overboard ? null : jobOf(shown, me.id);
  const seen = getPlayer(shown, me.id) ?? me;
  const list = <CrewList state={{ ...shown, ...(!busy && { phase: state.phase }) }} meId={me.id} live={!busy} away={away} said={beside ? undefined : said} open={over && !busy} />;
  const bar = (
    <header className="ftk-bar">
      <Mate player={me} name={isPhone && job ? false : me.name} />
      {job && <em>{job}</em>}
      {!me.overboard && !briefing && <Guns n={seen.guns} />}
      {menu}
    </header>
  );
  const nowBar = <NowBar mine={now.mine} look={look} title={now.title} text={now.text} beat={beat} silent={ritual} />;
  const shelf = <SecretShelf state={told} me={getPlayer(told, me.id) ?? me} letters={letters.all} covered={phones && !over} oneByOne={isPhone} />;

  if (!isPhone) {
    return (
      <div className="ftk-root ftk-desk" data-over={over || undefined}>
        {bar}
        {error}
        <main>
          <div className="ftk-desk-left">
            {over ? body : <ChartStage state={state} story={story} meId={me.id} phones={phones} considered={considered} turning={turning} zoom={zoom} captions={captions && !elsewhere} onInspect={onInspect} taps={taps} below />}
            <Voyage state={shown} meId={me.id} />
          </div>
          <div className="ftk-desk-right">
            {nowBar}
            {!over && <div className="ftk-do">{body}</div>}
            {!briefing && !over && shelf}
            {list}
          </div>
        </main>
      </div>
    );
  }

  const chart = (
    <VoyageBoard state={shown} lane={elsewhere ? null : laneOf(story, SAIL_MS)} onInspectNode={onInspect} />
  );
  // Without a TV the chart shares this small screen: on top while the ship sails or while you wait, under the
  // buttons on your turn, and away during a scene about people.
  const chartFits = !elsewhere && !over && !letter && !ritual && state.phase !== 'role_briefing' && (!event || event.kind === 'course' || !isScene(event.kind));
  const open = briefing ? 'play' : tab;
  return (
    <div className="ftk-root ftk-phone" data-tab={open} data-bare={briefing || undefined}>
      {bar}
      <div className="ftk-nowwrap">
        {nowBar}
        {now.mine && open !== 'play' && <button type="button" className="ftk-go" onClick={() => setTab('play')}>Go to your turn <ArrowRight size={20} aria-hidden="true" /></button>}
      </div>
      {error}
      {/* It stays there while another tab is open, or the card somebody has just picked would be forgotten. */}
      <main hidden={open !== 'play'} {...fresh}>
        {chartFits && !now.mine && chart}
        <div className="ftk-do">{body}</div>
        {chartFits && now.mine && chart}
        {beside && showHere && <button type="button" className="ftk-soft" onClick={() => setShowHere(false)}><Tv size={18} aria-hidden="true" /> I can see the TV now</button>}
      </main>
      {open !== 'play' && (
        <main>
          {open === 'secrets' && shelf}
          {open === 'chart' && <>{chart}<NextStop state={shown} /></>}
          {open === 'crew' && <>{list}<h3>Round by round</h3><Rounds state={shown} meId={me.id} /></>}
        </main>
      )}
      {!briefing && (
        <nav className="ftk-tabs" aria-label="Screens">
          {TABS.map((t) => (
            <button key={t.id} type="button" aria-current={open === t.id ? 'page' : undefined} data-call={(t.id === 'play' && now.mine && open !== 'play') || undefined} onClick={() => setTab(t.id)}>
              {t.icon}{t.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};
