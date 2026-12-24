import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon } from 'lucide-react';
import { buzz, CoachTip, type FirstTimeTips } from '../../hub/partyCoach';
import { HoldButton } from '../../hub/partyHold';
import { Segment, Stepper } from '../../hub/partyLobby';
import { fit, listNames } from '../../hub/words';
import { PickCharacter, PickName, scriptOptions, Sheet, type Move } from './Choose';
import { FACE, TEAM_WORDS } from './help';
import { handDistance } from './now';
import { animalOf } from './pieces';
import { tired } from './run';
import { byId, charName, describeStatement, displayAlive, hasStatus, isTraveller } from './scriptCore';
import {
  callExile, dayAbilities, dayOpen, exileBlock, nominationBlock, nomineeBlock, scriptArtist, scriptCanVote, scriptGiveToken, scriptGossip, scriptJudge,
  listeners, scriptJuggle, scriptMatron, scriptNominate, scriptSavant, scriptSlayer, scriptSpeech, scriptVote, wantNight, whisperBlock, WHISPERS_A_DAY, whispersLeft, type DayAbility,
} from './scriptEngine';
import { person } from './story';
import { storyFor } from './talk';
import type { BotcGameState, CharacterId, CharacterTeam, PlayerState, Statement, Whisper } from './types';
import { WhisperBox, WhisperSheet } from './Whispers';

interface Props { state: BotcGameState; me: PlayerState; onMove: Move }

// ---- Saying something ----

const ClaimSheet: React.FC<Props & { onDone: () => void }> = ({ state, me, onMove, onDone }) => {
  const [c, setC] = useState<CharacterId | null>(null);
  const [text, setText] = useState('');
  if (!c) {
    return (
      <Sheet title="Who do you say you are?" text="It may be a lie. Everybody sees it next to your name, and you can change it later." onBack={onDone}>
        <PickCharacter list={scriptOptions(state)} value={me.publicClaim ?? ''} onPick={(next) => { setC(next); setText(storyFor(state, me, next) ?? ''); }} />
      </Sheet>
    );
  }
  const said = `I’m the ${charName(c)}.${text.trim() ? ` ${text.trim()}` : ''}`;
  return (
    <Sheet title={`“I’m the ${charName(c)}.”`} onBack={() => setC(null)}>
      <label className="ct-field"><span>What did you learn? Change it as you like, or leave it empty</span><textarea rows={3} maxLength={180} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button type="button" className="ct-go" onClick={() => { onMove((s) => scriptSpeech(s, me.id, said, c)); onDone(); }}>Tell everybody</button>
    </Sheet>
  );
};

type Kind = Statement['t'];
const KINDS: readonly (readonly [Kind, string])[] = [
  ['alignment', 'Somebody is good or evil'], ['team', 'Somebody is on a certain team'], ['character', 'Somebody is a certain character'], ['same', 'Two players are on the same side'],
  ['inplay', 'A character is in this game'], ['outsiders', 'How many Outsiders there are'], ['impaired', 'Somebody is drunk or poisoned'], ['free', 'Something else'],
];
const ABOUT_ONE: readonly Kind[] = ['alignment', 'team', 'character', 'same', 'impaired'];

/** A sentence the app can check, put together by tapping. */
const StatementSheet: React.FC<{ state: BotcGameState; title: string; text: string; ask?: boolean; onSend: (st: Statement) => void; onBack: () => void }> = ({ state, title, text, ask, onSend, onBack }) => {
  const [kind, setKind] = useState<Kind | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [c, setC] = useState<CharacterId | ''>('');
  const [good, setGood] = useState<'good' | 'evil'>('evil');
  const [team, setTeam] = useState<CharacterTeam>('demon');
  const [n, setN] = useState(1);
  const [words, setWords] = useState('');
  const [a, b] = ids;
  if (!kind) {
    return (
      <Sheet title={title} text={text} onBack={onBack}>
        <div className="ct-options" data-many>
          {KINDS.filter(([id]) => id !== 'free' || state.storytellerMode === 'human').map(([id, label]) => <button key={id} type="button" onClick={() => setKind(id)}><b>{label}</b></button>)}
        </div>
      </Sheet>
    );
  }
  const st: Statement | null =
    kind === 'alignment' ? (a ? { t: kind, a, align: good } : null)
    : kind === 'team' ? (a ? { t: kind, a, team } : null)
    : kind === 'character' ? (a && c ? { t: kind, a, c } : null)
    : kind === 'same' ? (a && b ? { t: kind, a, b } : null)
    : kind === 'inplay' ? (c ? { t: kind, c } : null)
    : kind === 'outsiders' ? { t: kind, n }
    : kind === 'impaired' ? (a ? { t: kind, a } : null)
    : words.trim() ? { t: 'free', text: words.trim() } : null;
  const most = kind === 'same' ? 2 : 1;
  return (
    <Sheet title={KINDS.find(([id]) => id === kind)![1]} onBack={() => setKind(null)}>
      {ABOUT_ONE.includes(kind) && (
        <div className="ct-names is-small">
          {state.players.map((p) => (
            <button key={p.id} type="button" className="ct-name" aria-pressed={ids.includes(p.id)} onClick={() => setIds(ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id].slice(-most))}>
              <i aria-hidden="true">{animalOf(p)}</i><b style={fit(p.name)}>{p.name}</b>
            </button>
          ))}
        </div>
      )}
      {kind === 'alignment' && <Segment label="Good or evil" value={good} options={[{ id: 'good' as const, label: 'Good' }, { id: 'evil' as const, label: 'Evil' }]} onChange={setGood} />}
      {kind === 'team' && <Segment label="Team" value={team} options={(['townsfolk', 'outsider', 'minion', 'demon'] as const).map((t) => ({ id: t as CharacterTeam, label: TEAM_WORDS[t].one }))} onChange={setTeam} />}
      {(kind === 'character' || kind === 'inplay') && <PickCharacter list={scriptOptions(state)} value={c} onPick={setC} />}
      {kind === 'outsiders' && <Stepper label="Outsiders" value={n} min={0} max={4} onChange={setN} />}
      {kind === 'free' && <label className="ct-field"><span>In your own words</span><textarea rows={2} maxLength={160} value={words} onChange={(e) => setWords(e.target.value)} /></label>}
      <button type="button" className="ct-go" disabled={!st} onClick={() => st && onSend(st)}>{st ? `${ask ? 'Ask' : 'Say'}: “${describeStatement(state, st)}${ask ? '?' : '.'}”` : 'First fill it in'}</button>
    </Sheet>
  );
};

/** Names in twos: a player and a character, or two players who swap seats. */
const PairSheet: React.FC<Props & { what: 'juggler' | 'matron'; onDone: () => void }> = ({ state, me, what, onMove, onDone }) => {
  const [pairs, setPairs] = useState<[string, string][]>([]);
  const [first, setFirst] = useState<string | null>(null);
  const juggles = what === 'juggler';
  const most = juggles ? 5 : 3;
  const nameOf = (id: string) => byId(state, id)!.name;
  const used = new Set(pairs.flatMap((p) => (juggles ? [p[0]] : p)));
  const add = (second: string) => { setPairs([...pairs, [first!, second]]); setFirst(null); };
  return (
    <Sheet
      title={juggles ? 'Guess who is who' : 'Swap seats'}
      text={juggles ? `Up to 5 guesses, and everybody hears them. The real Juggler learns at night how many were right.` : 'Up to 3 pairs. Neighbors matter for some characters.'}
      onBack={first ? () => setFirst(null) : onDone}
    >
      {pairs.length > 0 && <ul className="ct-pairs">{pairs.map(([a, b], i) => <li key={a + b}><span>{nameOf(a)} {juggles ? 'is the' : 'and'} <b>{juggles ? charName(b as CharacterId) : nameOf(b)}</b></span><button type="button" className="ct-soft" onClick={() => setPairs(pairs.filter((_, j) => j !== i))}>Remove</button></li>)}</ul>}
      {pairs.length < most && !first && <PickName key={pairs.length} state={state} meId={me.id} people={state.players.filter((p) => !used.has(p.id))} confirm={(p) => (juggles ? `Who is ${p.id === me.id ? 'that' : p.name}?` : `${p.id === me.id ? 'You swap' : `${p.name} swaps`} with…`)} onPick={setFirst} />}
      {first && (juggles
        ? <PickCharacter list={scriptOptions(state)} value="" onPick={add} />
        : <PickName state={state} meId={me.id} people={state.players.filter((p) => p.id !== first && !used.has(p.id))} confirm={(p) => `Swap ${nameOf(first)} and ${p.name}`} onPick={add} />)}
      {!first && pairs.length > 0 && (
        <button
          type="button" className="ct-go"
          onClick={() => { onMove((s) => (juggles ? scriptJuggle(s, me.id, pairs.map(([id, c]) => ({ id, c: c as CharacterId }))) : scriptMatron(s, me.id, pairs))); onDone(); }}
        >
          {juggles ? `Say ${pairs.length === 1 ? 'this guess' : `these ${pairs.length} guesses`}` : `Swap ${pairs.length === 1 ? 'this pair' : `these ${pairs.length} pairs`}`}
        </button>
      )}
    </Sheet>
  );
};

// ---- What one can do by day ----

type Open = 'nominate' | 'claim' | 'exile' | 'whisper' | DayAbility['id'];

const ABILITY: Record<DayAbility['id'], { icon: string; label: string; text: string }> = {
  slayer: { icon: FACE.slayer, label: 'Shoot somebody as the Slayer', text: 'Everybody watches, and there is only one arrow. If you are the real Slayer and hit the Demon, it dies. If it is somebody else, nothing happens to them, but your arrow is gone. Anybody may pretend to be the Slayer.' },
  gossip: { icon: FACE.gossip, label: 'Gossip about somebody', text: 'Everybody hears it. If the real Gossip says something true, somebody dies tonight. Anybody may bluff.' },
  juggler: { icon: FACE.juggler, label: 'Guess who is who', text: '' },
  artist: { icon: FACE.artist, label: 'Ask your one question', text: 'Only you get the answer, and only once per game.' },
  savant: { icon: FACE.savant, label: 'Visit the Storyteller', text: 'You get two statements in secret: one is true, and one is false. Once a day.' },
  token: { icon: FACE.beggar, label: 'Give your last vote to the Beggar', text: 'You can’t vote any more, and the Beggar learns if you are good or evil.' },
  matron: { icon: FACE.matron, label: 'Swap seats', text: '' },
  judge: { icon: FACE.judge, label: 'Decide the vote yourself', text: 'Once per game you decide what happens to somebody who was nominated, whatever the others voted.' },
};

/** One thing to do, with the reason when it is not possible. */
export const Deed: React.FC<{ icon: string; label: string; note?: string | null; off?: string | null; onClick: () => void }> = ({ icon, label, note, off, onClick }) => (
  <button type="button" className="ct-deed" disabled={Boolean(off)} onClick={onClick}><i aria-hidden="true">{icon}</i><span><b>{label}</b>{(off || note) && <small>{off || note}</small>}</span></button>
);

export interface DayActionsProps extends Props {
  tips: FirstTimeTips;
  /** Other people play along, each on their own screen. */
  phones: boolean;
  away: ReadonlySet<string>;
  /** The town votes, or watches something. An open form waits here, with everything somebody has typed. */
  paused?: boolean;
  /** Somebody else has nominated while this player was still choosing a name. */
  onBeaten: () => void;
  /** Secret messages nobody has read yet, and what to do once one is read */
  whispers: readonly Whisper[];
  onHeard: (w: Whisper) => void;
  /** Somebody has been picked in another place, to whisper to. A new object every time. */
  whisperTo: { readonly id: string } | null;
  /** The last thing that happened, for whoever has missed it */
  lately?: React.ReactNode;
  /** Shown under the list, and gone while a form is open. */
  children?: React.ReactNode;
}

/** The day: talk, accuse somebody, use an ability, or say that it is time to sleep. */
export const DayActions: React.FC<DayActionsProps> = ({ state, me, tips, phones, away, onMove, paused, onBeaten, whispers, onHeard, whisperTo, lately, children }) => {
  const [open, setOpen] = useState<Open | null>(null);
  /** Whom to whisper to, if that is clear already */
  const [to, setTo] = useState<string | null>(null);
  const hush = (id: string | null) => { setTo(id); setOpen('whisper'); };
  useEffect(() => { if (whisperTo) hush(whisperTo.id); }, [whisperTo]);
  const back = () => setOpen(null);
  const dead = !displayAlive(state, me);
  const abilities = dayAbilities(state, me);
  const chosen = abilities.find((a) => a.id === open);
  const guests = state.players.filter((p) => isTraveller(p) && p.alive);
  // Something changed while the form was open, and it does not work any more.
  const gone = !paused && open !== null && open !== 'claim' && open !== 'whisper' && (!dayOpen(state) || Boolean(chosen?.reason) || (open === 'nominate' && nominationBlock(state, me) !== null));
  useEffect(() => { if (gone) setOpen(null); }, [gone]);
  // The town votes on somebody else now. Afterwards the list would be out of date, and the day may look different.
  const beaten = Boolean(paused && state.nomination && open === 'nominate');
  const beatenRef = useRef(onBeaten);
  beatenRef.current = onBeaten;
  useEffect(() => { if (beaten) { setOpen(null); beatenRef.current(); } }, [beaten]);
  const at = gone ? null : open;
  useEffect(() => { window.scrollTo({ top: 0 }); }, [at]);

  if (at === 'nominate') {
    return (
      <Sheet title="Who might be the Demon?" text="Once a day. Then everybody votes." onBack={back}>
        <PickName
          state={state} meId={me.id} people={state.players.filter((p) => !isTraveller(p))} off={(p) => nomineeBlock(state, p)}
          hint={(p) => (displayAlive(state, p) ? null : `${p.name} is dead already. To execute them would change nothing, and the day would be over.`)}
          confirm={(p) => (p.id === me.id ? 'Nominate yourself' : `Nominate ${p.name}`)} onPick={(id) => { onMove((s) => scriptNominate(s, me.id, id)); back(); }}
        />
      </Sheet>
    );
  }
  if (at === 'claim') return <ClaimSheet state={state} me={me} onMove={onMove} onDone={back} />;
  if (at === 'whisper') return <WhisperSheet key={to} state={state} me={me} to={to} secret={phones} onMove={onMove} onDone={back} />;
  if (at === 'exile') {
    return (
      <Sheet title="Send a Traveller away?" text="Everybody votes on it, dead or alive. It is no execution, so the town can still execute somebody today." onBack={back}>
        <PickName state={state} meId={me.id} people={guests} off={(p) => exileBlock(state, p)} confirm={(p) => `Ask to send ${p.id === me.id ? 'yourself' : p.name} away`} onPick={(id) => { onMove((s) => callExile(s, me.id, id)); back(); }} />
      </Sheet>
    );
  }
  if (at === 'slayer') {
    return (
      <Sheet title="Who gets the arrow?" text={ABILITY.slayer.text} onBack={back}>
        <PickName
          state={state} meId={me.id} people={state.players.filter((p) => p.id !== me.id)} off={(p) => (displayAlive(state, p) ? null : 'Dead')}
          button={(p) => <HoldButton key={p.id} className="ct-go" tone="red" label={`Hold to shoot ${p.name}`} holding="Aiming…" onDone={() => { onMove((s) => scriptSlayer(s, me.id, p.id)); back(); }} />}
        />
      </Sheet>
    );
  }
  if (at === 'gossip') return <StatementSheet state={state} title="What do you say?" text={ABILITY.gossip.text} onBack={back} onSend={(st) => { onMove((s) => scriptGossip(s, me.id, st)); back(); }} />;
  if (at === 'artist') return <StatementSheet state={state} title="What do you ask?" text={ABILITY.artist.text} ask onBack={back} onSend={(st) => { onMove((s) => scriptArtist(s, me.id, st)); back(); }} />;
  if (at === 'juggler' || at === 'matron') return <PairSheet state={state} me={me} what={at} onMove={onMove} onDone={back} />;
  if (at === 'savant' || at === 'token') {
    return (
      <Sheet title={ABILITY[at].label} text={ABILITY[at].text} onBack={back}>
        <button type="button" className="ct-go" onClick={() => { onMove((s) => (at === 'savant' ? scriptSavant(s, me.id) : scriptGiveToken(s, me.id))); back(); }}>{at === 'savant' ? 'Go there' : 'Give it away'}</button>
      </Sheet>
    );
  }
  if (at === 'judge') return <JudgeSheet state={state} me={me} onMove={onMove} onDone={back} />;

  const { yes, of } = tired(state, away);
  const sleepy = Boolean(state.sleepy?.includes(me.id));
  /** They were ready, and then something happened. */
  const roused = !sleepy && Boolean(state.roused?.includes(me.id));
  const mad = hasStatus(state, me, 'mad');
  const claimed = me.publicClaim && !isTraveller(me) ? charName(me.publicClaim) : null;
  const left = whispersLeft(state, me.id);
  return (
    <>
      <WhisperBox state={state} me={me} unread={whispers} secret={phones} onRead={onHeard} onAnswer={whisperBlock(state, me.id) ? undefined : hush} />
      {dead && <CoachTip tips={tips} id="dead" title="Dead, but still in the game">You win or lose with your team as before, and you may say anything you like. Only nominating is over, and you can vote just once more.</CoachTip>}
      {!dead && <CoachTip tips={tips} id="day" title="How does a day work?">Nominate whoever looks like the Demon, and everybody votes. Whoever has the most votes when the day ends is executed.</CoachTip>}
      {!dead && state.day > 1 && !tips.isNew('day') && <CoachTip tips={tips} id="trust" title="Whom can you believe?">Nobody has to tell the truth.{state.players.filter((p) => !isTraveller(p)).length >= 7 ? ' The evil players know each other and lie together.' : ''} And even what your own phone tells you may be wrong now and then: somebody could be drunk or poisoned without knowing it.</CoachTip>}
      {lately}
      {mad && <p className="ct-warn">🌀 Make everybody believe that you are the {charName(mad.character!)}, or you may be executed. Say it with “Say who you are”.</p>}
      {me.roleId === 'beggar' && <p className="ct-warn">🥣 {me.v!.tokens ? `You have ${me.v!.tokens} ${me.v!.tokens === 1 ? 'vote' : 'votes'} from dead players.` : 'You can only vote when a dead player gives you their vote. Ask for one!'}</p>}
      <div className="ct-deeds">
        {!dead && <Deed icon="👉" label="Nominate somebody" note="Then everybody votes" off={nominationBlock(state, me)} onClick={() => setOpen('nominate')} />}
        {!isTraveller(me) && <Deed icon="💬" label={claimed ? 'Change who you say you are' : 'Say who you are'} note={claimed ? `You say: ${claimed}` : 'True or not'} onClick={() => setOpen('claim')} />}
        {phones && listeners(state, me.id).length > 0 && <Deed icon="🤫" label="Whisper to somebody" note={left === WHISPERS_A_DAY ? 'Only they can read it' : `${left} left today`} off={whisperBlock(state, me.id)} onClick={() => hush(null)} />}
        {abilities.map((a) => <Deed key={a.id} icon={ABILITY[a.id].icon} label={ABILITY[a.id].label} note={a.open ? 'Anybody may pretend' : null} off={a.reason} onClick={() => setOpen(a.id)} />)}
        {guests.length > 0 && <Deed icon="👋" label="Send a Traveller away" note={listNames(guests.map((p) => p.name))} off={dayOpen(state) ? null : 'Not now'} onClick={() => setOpen('exile')} />}
      </div>
      <button type="button" className="ct-sleepy" aria-pressed={sleepy} data-again={roused || undefined} onClick={() => { buzz(12); onMove((s) => wantNight(s, me.id, !sleepy)); }}>
        {sleepy ? <Check size={22} aria-hidden="true" /> : <Moon size={22} aria-hidden="true" />}
        <span><b>{!phones ? 'End the day' : sleepy ? 'You are ready for the night' : roused ? 'Still ready for the night?' : 'I’m done. Ready for the night'}</b>{phones && <small>{sleepy ? `${yes} of ${of} so far. Tap to talk on` : `${roused ? 'Something has happened, so everybody is asked again. ' : ''}${yes} of ${of} so far. Night falls when more than half want it`}</small>}</span>
      </button>
      {children}
    </>
  );
};

const JudgeSheet: React.FC<Props & { onDone: () => void }> = ({ state, me, onMove, onDone }) => {
  const who = person(state, state.nomination?.nomineeId ?? state.v2!.lastNomination?.nomineeId, me.id);
  const rule = (pass: boolean) => { onMove((s) => scriptJudge(s, me.id, pass)); onDone(); };
  return (
    <Sheet title={`What happens to ${who.low}?`} text={ABILITY.judge.text} onBack={onDone}>
      <HoldButton className="ct-go" tone="red" label={`Hold to execute ${who.low}`} holding="Executing…" onDone={() => rule(true)} />
      <HoldButton className="ct-go" label={`Hold to let ${who.low} go`} holding="Letting go…" onDone={() => rule(false)} />
    </Sheet>
  );
};

// ---- Voting ----

/** Two big buttons. The choice can be changed until the clock hand is at this player’s seat. */
export const VotePanel: React.FC<Props & { tips: FirstTimeTips; /** Somebody holds up the vote */ urgent?: React.ReactNode; children?: React.ReactNode }> = ({ state, me, tips, onMove, urgent, children }) => {
  const [judging, setJudging] = useState(false);
  const nom = state.nomination!;
  const who = person(state, nom.nomineeId, me.id);
  const may = scriptCanVote(state, me);
  const chosen = nom.votes[me.id];
  const far = handDistance(state, me.id);
  const last = !me.alive && !nom.exile && may.isGhostVote;
  const master = me.perceivedRoleId === 'butler' && !nom.exile ? byId(state, me.butlerMasterId) : undefined;
  const judge = dayAbilities(state, me).find((a) => a.id === 'judge' && !a.reason);
  const vote = (choice: 'yes' | 'no') => {
    buzz(choice === 'yes' ? [14, 40, 24] : 12);
    const about = nom.nomineeId;
    onMove((s) => scriptVote(s, me.id, choice), (_, now) => now.phase === 'day_voting' && now.nomination?.nomineeId === about);
  };
  if (judging && judge) return <JudgeSheet state={state} me={me} onMove={onMove} onDone={() => setJudging(false)} />;
  return (
    <>
      <div className="ct-vote" data-close={(far !== null && far <= 2 && may.allowed) || undefined} data-over={!may.allowed || undefined}>
        <button type="button" data-way="yes" aria-pressed={chosen === 'yes'} disabled={!may.allowed} onClick={() => vote('yes')}>
          <i aria-hidden="true">✋</i><b>Yes</b><small>{nom.exile ? (who.me ? 'Leave the town' : `Send ${who.low} away`) : who.me ? 'Execute yourself' : `Execute ${who.low}`}</small>
        </button>
        <button type="button" data-way="no" aria-pressed={chosen === 'no'} disabled={!may.allowed} onClick={() => vote('no')}>
          <i aria-hidden="true">✊</i><b>No</b><small>{nom.exile ? (who.me ? 'Stay here' : `${who.name} may stay`) : who.me ? 'Stay alive' : `Let ${who.low} live`}</small>
        </button>
      </div>
      {may.allowed ? (
        <p className="ct-fine">
          {last ? '👻 This is your one last vote. It is only used up if you say yes. ' : ''}
          {master ? `🤵 Your yes only counts if ${master.name} says yes, too. ` : ''}
          {chosen ? 'You can change it until the hand is at your seat.' : 'The others see it when the clock hand gets to you.'}
        </p>
      ) : chosen && far === null && nom.counted !== undefined ? <p className="ct-fine">The hand has passed you. Your vote was {chosen === 'yes' ? 'yes' : 'no'}.</p> : <p className="ct-fine">{may.reason}</p>}
      {urgent}
      {nom.exile
        ? <CoachTip tips={tips} id="exile" title="Sending a Traveller away">Everybody votes, dead or alive. If at least half say yes, the Traveller has to go. It uses up nobody’s last vote, and the town can still execute somebody today.</CoachTip>
        : <CoachTip tips={tips} id="vote" title="How voting works">Everybody says yes or no in secret. Then the clock hand goes around the table, and shows the votes one by one.</CoachTip>}
      {judge && <Deed icon={ABILITY.judge.icon} label={ABILITY.judge.label} onClick={() => setJudging(true)} />}
      {children}
    </>
  );
};
