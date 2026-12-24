import React, { useEffect, useState } from 'react';
import { buzz } from '../../hub/partyCoach';
import { HoldToSee } from '../../hub/partyHold';
import { listNames } from '../../hub/words';
import { PickName, Sheet, type Move } from './Choose';
import { animalOf } from './pieces';
import { byId } from './scriptCore';
import { listeners, scriptWhisper, WHISPER_LENGTH, whisperBlock, whispersLeft } from './scriptEngine';
import { whisperIdeas } from './talk';
import type { BotcGameState, PlayerState, Whisper } from './types';

/*
 * Secret messages by day. In the real game people go into the kitchen for this. Everybody sees who whispers to
 * whom, only the other phone can read it, and at the very end the whole town does.
 */

/** Remembered as read under this name, next to the messages from the Storyteller. */
export const whisperKey = (w: Whisper) => `w${w.id}`;

export const whispersTo = (s: BotcGameState, id: string): Whisper[] => (s.whispers ?? []).filter((w) => w.to === id);

const WhisperText: React.FC<{ state: BotcGameState; whisper: Whisper; meId: string }> = ({ state, whisper: w, meId }) => {
  const [from, to] = [byId(state, w.from)!, byId(state, w.to)!];
  return (
    <div className="ct-note">
      <strong>{w.from === meId ? `You, to ${animalOf(to)} ${to.name}` : `${animalOf(from)} ${from.name} whispers`}</strong>
      <p>“{w.text}”</p>
    </div>
  );
};

/** Somebody has whispered to this player: hold to read it, then answer or put it away. One at a time. */
export const WhisperBox: React.FC<{
  state: BotcGameState; me: PlayerState; unread: readonly Whisper[]; secret: boolean; onRead: (w: Whisper) => void;
  /** Left out while nobody can whisper */
  onAnswer?: (to: string) => void;
}> = ({ state, me, unread, secret, onRead, onAnswer }) => {
  const w = unread[0];
  const [seen, setSeen] = useState<number | null>(null);
  const newest = unread.at(-1)?.id;
  useEffect(() => { if (newest !== undefined) buzz([16, 60, 16, 60, 16]); }, [newest]);
  if (!w) return null;
  const from = byId(state, w.from)!;
  const read = !secret || seen === w.id;
  const text = <WhisperText state={state} whisper={w} meId={me.id} />;
  return (
    <section className="ct-hush" aria-label={`${from.name} whispers to you`}>
      <h3><i aria-hidden="true">🤫</i> {from.name} whispers to you{unread.length > 1 && <small> 1 of {unread.length}</small>}</h3>
      {secret ? <HoldToSee label="Hold to read" onSeen={() => setSeen(w.id)}>{text}</HoldToSee> : text}
      {read && (
        <div>
          {onAnswer && <button type="button" className="ct-soft" onClick={() => { onRead(w); onAnswer(w.from); }}>Whisper back</button>}
          <button type="button" className="ct-soft" onClick={() => onRead(w)}>Put it away</button>
        </div>
      )}
    </section>
  );
};

/** Everything somebody has whispered or heard, newest first. */
export const WhisperList: React.FC<{ state: BotcGameState; me: PlayerState }> = ({ state, me }) => (
  <div className="ct-notes">
    {(state.whispers ?? []).filter((w) => w.from === me.id || w.to === me.id).reverse().map((w) => <WhisperText key={w.id} state={state} whisper={w} meId={me.id} />)}
  </div>
);

/** Whom to whisper to, then what. */
export const WhisperSheet: React.FC<{ state: BotcGameState; me: PlayerState; to: string | null; secret: boolean; onMove: Move; onDone: () => void }> = ({ state, me, to, secret, onMove, onDone }) => {
  const people = listeners(state, me.id);
  const only = to ?? (people.length === 1 ? people[0].id : null);
  const [id, setId] = useState(only);
  const [text, setText] = useState('');
  const other = people.find((p) => p.id === id);
  const left = whispersLeft(state, me.id);
  const block = whisperBlock(state, me.id);
  /** What they whispered last, to look at while answering */
  const heard = (state.whispers ?? []).filter((w) => w.from === id && w.to === me.id && w.day === state.day).at(-1);
  if (!other) {
    return (
      <Sheet title="Whisper to whom?" text="Only they can read it. The town sees that you whisper, but not what." onBack={onDone}>
        <PickName state={state} meId={me.id} people={people} confirm={(p) => `Whisper to ${p.name}`} onPick={setId} />
      </Sheet>
    );
  }
  return (
    <Sheet title={`Whisper to ${other.name}`} onBack={() => (only ? onDone() : setId(null))}>
      {heard && (secret
        ? <HoldToSee label={`What ${other.name} whispered`}><WhisperText state={state} whisper={heard} meId={me.id} /></HoldToSee>
        : <WhisperText state={state} whisper={heard} meId={me.id} />)}
      <label className="ct-field">
        <span>Only {other.name} can read it. After the game, everybody can</span>
        <textarea rows={3} maxLength={WHISPER_LENGTH} value={text} placeholder="Type something, or tap one of these" onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="ct-ideas" role="group" aria-label="Ideas">
        {whisperIdeas(state, me, other).map((x) => <button key={x} type="button" aria-pressed={text === x} onClick={() => setText(x)}>“{x}”</button>)}
      </div>
      <p className="ct-fine">You can whisper {left} {left === 1 ? 'more time' : 'more times'} today.</p>
      <button
        type="button" className="ct-go" disabled={!text.trim() || block !== null}
        onClick={() => { onMove((s) => scriptWhisper(s, me.id, other.id, text), (before, now) => before.day === now.day && !whisperBlock(now, me.id)); onDone(); }}
      >
        {block ?? (text.trim() ? `Whisper it to ${other.name}` : 'First write something')}
      </button>
    </Sheet>
  );
};

/** Who has whispered with whom today. The whole town has seen it. */
export const WhispersToday: React.FC<{ state: BotcGameState; meId: string | null }> = ({ state, meId }) => {
  const pairs = new Map<string, string>();
  for (const w of state.whispers ?? []) {
    if (w.day !== state.day) continue;
    const two = [w.from, w.to].sort((a, b) => Number(b === meId) - Number(a === meId) || a.localeCompare(b));
    pairs.set(two.join(), listNames(two.map((id) => (id === meId ? 'You' : byId(state, id)!.name))));
  }
  return pairs.size > 0 && <p className="ct-hushed"><i aria-hidden="true">🤫</i> <b>Whispered today:</b> {[...pairs.values()].join('; ')}</p>;
};
