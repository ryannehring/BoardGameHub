import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { TapSaved } from '../../hub/BackAgain';
import { CoachTip, NowBar, type FirstTimeTips } from '../../hub/partyCoach';
import { HoldButton } from '../../hub/partyHold';
import { PartyDialog } from '../../hub/PartyDialog';
import { listNames, offlineNow } from '../../hub/words';
import { boardOf } from './board';
import { PickCharacter, PickName, Question, scriptOptions } from './Choose';
import type { Move } from './Choose';
import { storytellerSendWhisper } from './engine';
import { FACE, plainAbility } from './help';
import { holdingUp, type Now } from './now';
import { TownTalk, VotesToday } from './People';
import { animalOf, Char, CharacterList, TEAM_TOKEN } from './pieces';
import { act, finishSetup, standIn, tired, wantsToAct } from './run';
import { byId, charName, isNightPhase, isTraveller, living, teamOf } from './scriptCore';
import {
  answerPrompt, bishopActive, dayOpen, endDayBlock, executeForMadness, madnessReason, nomineeBlock, reminders, scriptDawn, scriptEndDay, startCount,
  storytellerNominate, storytellerOverride, type Override,
} from './scriptEngine';
import { captionOf, person, votes, whyOver, winTitle, type Story } from './story';
import { PhoneScene } from './StoryScenes';
import { TownBoard } from './TownBoard';
import { TownTruth } from './EndStory';
import type { BotcGameState, PlayerState, PublicSpeechEntry, Whisper } from './types';

/* The Storyteller’s own screen: who everybody really is, and everything that waits for a decision. */

/** The Storyteller changed what is true about somebody. */
const SeatTools: React.FC<{ state: BotcGameState; player: PlayerState; onMove: Move }> = ({ state, player: p, onMove }) => {
  const [text, setText] = useState('');
  const [swapping, setSwapping] = useState(false);
  /** What is about to change. It takes a second tap, because everybody would feel a slip of the finger. */
  const [plan, setPlan] = useState<{ o: Override; label: string } | null>(null);
  const over = state.phase === 'game_over';
  const change = (o: Override) => onMove((s) => storytellerOverride(s, o));
  const marks = reminders(state, p);
  const why = madnessReason(state, p);
  const has = (type: 'drunk' | 'poisoned') => state.v2!.statuses.some((x) => x.playerId === p.id && x.type === type && x.sourceChar === null);
  const tool = (o: Override, label: string, sure = `${label}: ${p.name}`) => (
    <button type="button" className="ct-soft" aria-pressed={plan?.o.k === o.k} onClick={() => setPlan(plan?.o.k === o.k ? null : { o, label: sure })}>{label}</button>
  );
  if (swapping) {
    return (
      <>
        <p>{p.name} is the {charName(p.roleId)} now. Who do they become?</p>
        <PickCharacter list={scriptOptions(state)} value={p.roleId} onPick={(c) => { change({ k: 'character', p: p.id, c }); setSwapping(false); }} />
        <button type="button" className="ct-soft" onClick={() => setSwapping(false)}>Leave it as it is</button>
      </>
    );
  }
  return (
    <div className="ct-person">
      <header>
        <img src={TEAM_TOKEN[teamOf(p.roleId)]} alt="" />
        <div><span>{p.alignment === 'evil' ? 'Evil' : 'Good'}{living(p) ? '' : `. Dead${p.hasGhostVote ? ', 1 vote left' : ''}`}</span><strong>{FACE[p.roleId]} {charName(p.roleId)}</strong></div>
      </header>
      <p>On their card: “{plainAbility(p.roleId)}”</p>
      {marks.length > 0 && <ul className="ct-tags">{marks.map((m) => <li key={m}>{m}</li>)}</ul>}
      {why && <p className="ct-warn">🌀 {why}</p>}
      {!over && !p.isAI && (
        <section>
          <h3>A secret message for {p.name}</h3>
          <textarea aria-label={`Message for ${p.name}`} rows={2} maxLength={260} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" className="ct-soft" disabled={!text.trim()} onClick={() => { onMove((s) => storytellerSendWhisper(s, p.id, 'From the Storyteller', text)); setText(''); }}><Send size={17} aria-hidden="true" /> Send it</button>
        </section>
      )}
      {p.nightInbox.length > 0 && (
        <section>
          <h3>What {p.name} was told</h3>
          <ul className="ct-quotes">{[...p.nightInbox].reverse().map((m) => <li key={m.id}><small>Night {m.night}</small><b>{m.title}.</b> {m.body}</li>)}</ul>
        </section>
      )}
      {!over && (
        <section>
          <h3>Change something</h3>
          <div className="ct-changes">
            {living(p) ? tool({ k: 'alive', p: p.id }, 'Kill', `Kill ${p.name}`) : tool({ k: 'alive', p: p.id }, 'Bring back to life')}
            {tool({ k: 'drunk', p: p.id }, has('drunk') ? 'Not drunk any more' : 'Make drunk')}
            {tool({ k: 'poisoned', p: p.id }, has('poisoned') ? 'Not poisoned any more' : 'Poison', has('poisoned') ? undefined : `Poison ${p.name}`)}
            {tool({ k: 'alignment', p: p.id }, `Make ${p.alignment === 'good' ? 'evil' : 'good'}`)}
            {!p.alive && tool({ k: 'ghost', p: p.id }, p.hasGhostVote ? 'Take the last vote away' : 'Give the last vote back')}
            {!isTraveller(p) && <button type="button" className="ct-soft" onClick={() => setSwapping(true)}>Another character</button>}
          </div>
          {plan && <button type="button" className="ct-go" onClick={() => { change(plan.o); setPlan(null); }}>{plan.label}</button>}
          {dayOpen(state) && !state.executionOccurredToday && !isTraveller(p) && living(p) && <HoldButton className="ct-go" tone="red" label={`Hold to execute ${p.name} right now`} holding="Executing…" onDone={() => onMove((s) => executeForMadness(s, p.id))} />}
        </section>
      )}
    </div>
  );
};

function nowForTeller(s: BotcGameState, story: Story, away: ReadonlySet<string>): Now {
  const say = (mine: boolean, title: string, text?: string): Now => ({ mine, title, text });
  if (story.busy && story.event) return { mine: false, ...captionOf(story.event, story.step, s, null, Boolean(s.together)) };
  if (s.phase === 'game_over') return say(false, winTitle(s.winner), whyOver(s, null));
  const asked = s.v2!.prompt;
  if (asked?.to === 'st') return say(true, 'You decide', asked.title);
  const late = holdingUp(s).map((p) => p.name);
  const waiting = late.length > 3 ? `Waiting for ${late.length} players.` : late.length ? `Waiting for ${listNames(late)}.` : undefined;
  if (asked) return say(false, `Waiting for ${person(s, asked.to, null).name}`, asked.title);
  if (s.phase === 'night_info') return late.length ? say(false, 'Everybody reads their message', waiting) : say(true, 'The night is over', 'Let the sun rise when you are ready.');
  if (isNightPhase(s)) return say(false, `Night ${s.day}`, waiting ?? 'The town is asleep.');
  if (s.phase === 'day_voting') return say(false, `A vote about ${person(s, s.nomination!.nomineeId, null).low}`, waiting ?? 'The clock hand counts the votes.');
  const { yes, of, enough } = tired(s, away);
  const block = s.onTheBlock && `${person(s, s.onTheBlock.playerId, null).name} is about to die with ${votes(s.onTheBlock.votes)}. `;
  return say(enough, enough ? 'The town is ready for the night' : 'The town is talking', `${block ?? ''}${of ? `${yes} of ${of} are ready for the night.` : 'Let a computer player act, or end the day.'}`);
}

export interface GrimoireProps {
  state: BotcGameState;
  story: Story;
  isPhone: boolean;
  /** A TV shows the town and the scenes. */
  beside: boolean;
  tips: FirstTimeTips;
  away: ReadonlySet<string>;
  speech: PublicSpeechEntry | null;
  whisper: Whisper | null;
  menu: React.ReactNode;
  connected: boolean;
  unsent: boolean;
  error: React.ReactNode;
  onMove: Move;
  final: React.ReactNode;
}

export const Grimoire: React.FC<GrimoireProps> = ({ state, story, isPhone, beside, tips, away, speech, whisper, menu, connected, unsent, error, onMove, final }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [nominating, setNominating] = useState(false);
  const { busy, event } = story;
  const over = state.phase === 'game_over';
  const asked = !busy ? state.v2!.prompt : null;
  const day = !busy && dayOpen(state);
  const late = !busy ? holdingUp(state) : [];
  const waitsFor = asked && asked.to !== 'st' ? byId(state, asked.to) : undefined;
  const stuck = waitsFor && !waitsFor.isAI ? [waitsFor] : late;
  const bishop = day && bishopActive(state) && !state.executionOccurredToday;
  const block = endDayBlock(state);
  let now = nowForTeller(state, story, away);
  if (!connected) now = { mine: false, ...offlineNow(unsent) };
  const beat = `${state.day}-${state.phase}-${asked?.id ?? ''}`;
  useEffect(() => { setNominating(false); if (isPhone) window.scrollTo({ top: 0 }); }, [beat, isPhone]);

  const todo = over ? (
    // The others have not seen the end yet.
    <>{!busy && final}<TownTruth state={state} /></>
  ) : nominating && bishop ? (
    <>
      <PickName state={state} meId={null} people={state.players} off={(p) => nomineeBlock(state, p)} confirm={(p) => `Nominate ${p.name}`} onPick={(id) => { onMove((s) => storytellerNominate(s, id)); setNominating(false); }} />
      <button type="button" className="ct-soft" onClick={() => setNominating(false)}>Back</button>
    </>
  ) : asked?.to === 'st' ? (
    <>
      <CoachTip tips={tips} id="teller" title="You are the Storyteller">You see everything, and you are on nobody’s side. The app knows the rules and asks you when something is up to you. Keep it exciting for both teams, and don’t show anybody your screen!</CoachTip>
      <Question key={asked.id} state={state} prompt={asked} meId={null} secret={false} onAnswer={(a) => onMove((s) => answerPrompt(s, asked.id, a), (_, s) => s.v2?.prompt?.id === asked.id)} />
      {!state.v2!.ready && <button type="button" className="ct-soft" onClick={() => onMove(finishSetup, (_, s) => !s.v2?.ready)}>Let the app choose the rest and start</button>}
    </>
  ) : busy ? story.held && <TapSaved /> : (
    <>
      {state.phase === 'night_info' && <button type="button" className={late.length ? 'ct-soft' : 'ct-go'} onClick={() => onMove(scriptDawn, (_, s) => s.phase === 'night_info')}>{late.length ? 'Let the sun rise without waiting' : 'Let the sun rise'}</button>}
      {state.phase === 'day_voting' && state.nomination?.counted === undefined && late.length > 0 && <button type="button" className="ct-soft" onClick={() => onMove(startCount, (_, s) => s.phase === 'day_voting')}>Start counting now</button>}
      {bishop && (
        <>
          <p>While the Bishop is in play, only you nominate.{state.v2!.bishopNeeds ? ` Today you still have to nominate ${state.v2!.bishopNeeds === 'evil' ? 'an evil' : 'a good'} player.` : ''}</p>
          <button type="button" className="ct-soft" onClick={() => setNominating(true)}>Nominate somebody</button>
        </>
      )}
      {day && state.players.some((p) => p.isAI) && !bishop && <button type="button" className="ct-soft" disabled={!wantsToAct(state)} onClick={() => onMove(act)}>{wantsToAct(state) ? 'Let a computer player act' : 'The computer players have nothing to do'}</button>}
      {day && (block ? <p className="ct-fine">{block}</p> : <HoldButton className="ct-go" label={state.onTheBlock ? `Hold to end the day: ${person(state, state.onTheBlock.playerId, null).name} dies` : 'Hold to end the day'} holding="Night is falling…" onDone={() => onMove(scriptEndDay)} />)}
      {stuck.length > 0 && (
        <details className="ct-more">
          <summary>Is somebody missing?</summary>
          <p>The computer can play for them until they are back.</p>
          <div className="ct-changes">{stuck.map((p) => <button key={p.id} type="button" className="ct-soft" onClick={() => onMove((s) => standIn(s, p.id))}>🤖 Play for {p.name}</button>)}</div>
        </details>
      )}
    </>
  );

  const seats = (
    <ul className="ct-book" aria-label="The Grimoire">
      {state.players.map((p) => {
        const marks = reminders(state, p);
        return (
          <li key={p.id} data-dead={!living(p) || undefined} data-team={teamOf(p.roleId)}>
            <button type="button" onClick={() => setOpen(p.id)}>
              <i aria-hidden="true">{FACE[p.roleId]}</i>
              <span>
                <b>{animalOf(p)} {p.name}{p.sub && <i role="img" aria-label="the computer plays for them"> 🤖</i>}</b>
                <small>{charName(p.roleId)}{isTraveller(p) ? `, ${p.alignment}` : p.alignment === (teamOf(p.roleId) === 'townsfolk' || teamOf(p.roleId) === 'outsider' ? 'good' : 'evil') ? '' : `, but ${p.alignment}`}{living(p) ? '' : '. Dead'}</small>
                {marks.length > 0 && <em>{marks.join(' · ')}</em>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  const lies = state.demonBluffs.length > 0 && <p className="ct-lies">Safe lies for the Demon: {state.demonBluffs.map((c) => <Char key={c} c={c} />)}</p>;
  const more = !over && (
    <>
      {!isNightPhase(state) && <div className="ct-feed"><VotesToday state={story.shown} meId={null} /><TownTalk state={story.shown} meId={null} most={8} /></div>}
      <details className="ct-more"><summary>Your notes so far</summary><TownTruth state={state} /></details>
      <details className="ct-more"><summary>All characters</summary><CharacterList scriptId={state.scriptId} guests={state.players.filter(isTraveller).map((p) => p.roleId)} /></details>
      <details className="ct-more">
        <summary>End the game</summary>
        <div className="ct-changes">{(['good', 'evil'] as const).map((align) => <HoldButton key={align} className="ct-go" tone="red" label={`Hold: ${align} wins`} holding="Ending the game…" onDone={() => onMove((s) => storytellerOverride(s, { k: 'win', align }))} />)}</div>
      </details>
    </>
  );
  const opened = byId(state, open);
  const detail = opened && (
    <PartyDialog title={`${animalOf(opened)} ${opened.name}`} onClose={() => setOpen(null)} className="ct-pop">
      <SeatTools key={opened.id} state={state} player={opened} onMove={onMove} />
    </PartyDialog>
  );
  const bar = <header className="ct-bar"><b className="ct-logo">📖 Storyteller</b>{menu}</header>;
  const nowBar = <NowBar mine={now.mine} title={now.title} text={now.text} beat={beat} />;
  if (!isPhone) {
    return (
      <div className="ct-root ct-desk" data-night={isNightPhase(story.shown) || undefined}>
        {bar}
        {error}
        <main>
          <div className="ct-desk-left"><TownBoard board={boardOf(state, story, null, speech?.playerId, true)} meId={null} away={away} speech={busy ? null : speech} whisper={busy ? null : whisper} onInspect={setOpen} /></div>
          <div className="ct-desk-right">{nowBar}<div className="ct-do">{todo}</div>{lies}{seats}{more}</div>
        </main>
        {detail}
      </div>
    );
  }
  return (
    <div className="ct-root ct-phone" data-bare data-night={isNightPhase(story.shown) || undefined}>
      {bar}
      <div className="ct-nowwrap">{nowBar}</div>
      {error}
      <main>
        {busy && event && !beside && !state.brisk && <PhoneScene story={story} state={state} meId={null} phones={Boolean(state.together)} />}
        <div className="ct-do">{todo}</div>
        {lies}
        {seats}
        {more}
      </main>
      {detail}
    </div>
  );
};
