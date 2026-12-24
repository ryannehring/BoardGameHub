import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { HoldToSee } from '../../hub/partyHold';
import { fit, listNames } from '../../hub/words';
import { SCRIPTS } from './data';
import { FACE, TEAM_WORDS } from './help';
import { animalOf } from './pieces';
import { byId, charName, displayAlive, isTraveller, teamOf, validAnswer } from './scriptCore';
import type { BotcGameState, CharacterId, CharacterTeam, PlayerState, PromptAnswer, PromptOption, ScriptPrompt } from './types';

/* Names to tap, characters to tap, and questions from the Storyteller. */

/**
 * Changes the game. `still` says whether the move still makes sense when others moved in the meantime. Without
 * it, it does, as long as the day and the phase are the same.
 */
export type Move = (update: (s: BotcGameState) => BotcGameState, still?: (before: BotcGameState, now: BotcGameState) => boolean, quiet?: boolean) => void;

/** Something to fill in, in place of the list of things to do. */
export const Sheet: React.FC<{ title: string; text?: React.ReactNode; onBack: () => void; children: React.ReactNode }> = ({ title, text, onBack, children }) => (
  <section className="ct-sheet" aria-label={title}>
    <header><button type="button" className="ct-soft" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" /> Back</button><h2>{title}</h2></header>
    {text && <p>{text}</p>}
    {children}
  </section>
);

export const NameButton: React.FC<{
  state: BotcGameState; player: PlayerState; meId: string | null; on?: boolean; off?: string | null; note?: React.ReactNode; onTap: () => void;
}> = ({ state, player, meId, on, off, note, onTap }) => {
  const dead = !displayAlive(state, player);
  const name = player.id === meId ? 'Yourself' : player.name;
  const said = player.publicClaim ? (isTraveller(player) ? charName(player.publicClaim) : `Says: ${charName(player.publicClaim)}`) : null;
  const below = off ?? note ?? [dead && 'Dead', said].filter(Boolean).join('. ');
  return (
    <button type="button" className="ct-name" aria-pressed={Boolean(on)} disabled={Boolean(off)} data-dead={dead || undefined} onClick={onTap}>
      <i aria-hidden="true">{animalOf(player)}</i>
      <b style={fit(name)}>{name}</b>
      <small style={typeof below === 'string' ? fit(below) : undefined}>{below}</small>
    </button>
  );
};

/** Tap a name, then confirm. One tap alone never does anything that can’t be undone. */
export const PickName: React.FC<{
  state: BotcGameState; meId: string | null; people: readonly PlayerState[]; off?: (p: PlayerState) => string | null;
  /** Draws the button, for moves that need more than a tap */
  button?: (p: PlayerState) => React.ReactNode; confirm?: (p: PlayerState) => string; tone?: string; onPick?: (id: string) => void;
  /** Something worth knowing about whoever is picked */
  hint?: (p: PlayerState) => string | null;
}> = ({ state, meId, people, off, button, confirm, tone, onPick, hint }) => {
  const [id, setId] = useState<string | null>(null);
  const picked = people.find((p) => p.id === id);
  return (
    <>
      <div className="ct-names">
        {people.map((p) => <NameButton key={p.id} state={state} player={p} meId={meId} on={p.id === id} off={off?.(p)} onTap={() => setId(p.id)} />)}
      </div>
      {picked && hint?.(picked) && <p className="ct-warn">{hint(picked)}</p>}
      {picked && button ? button(picked) : (
        <button type="button" className="ct-go" data-tone={tone} disabled={!picked} onClick={() => picked && onPick?.(picked.id)}>{picked && confirm ? confirm(picked) : 'Tap a name first'}</button>
      )}
    </>
  );
};

const TEAMS: readonly CharacterTeam[] = ['townsfolk', 'outsider', 'minion', 'demon', 'traveller'];

/** All characters as buttons, sorted by team and then by name, so the order gives nothing away. */
export const PickCharacter: React.FC<{ list: readonly PromptOption[]; value: string; onPick: (c: CharacterId) => void }> = ({ list, value, onPick }) => (
  <div className="ct-chars">
    {TEAMS.map((team) => {
      const rows = list.filter((o) => teamOf(o.id as CharacterId) === team).sort((a, b) => a.label.localeCompare(b.label));
      return rows.length > 0 && (
        <section key={team} data-team={team}>
          <h4>{TEAM_WORDS[team].many}</h4>
          <div>
            {rows.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} disabled={Boolean(o.reason)} title={o.reason} onClick={() => onPick(o.id as CharacterId)}><i aria-hidden="true">{FACE[o.id as CharacterId]}</i> {o.label}</button>)}
          </div>
        </section>
      );
    })}
  </div>
);

export const scriptOptions = (s: BotcGameState): PromptOption[] => SCRIPTS[s.scriptId].characters.map((c) => ({ id: c.id, label: c.name }));

/**
 * One question: names, a character, an option or a text, then a button. `secret`: others sit close by, so the
 * question stays covered, and a name that is not allowed looks like all the others until it is tapped.
 */
export const Question: React.FC<{
  state: BotcGameState; prompt: Omit<ScriptPrompt, 'id'>; meId: string | null; secret: boolean; onAnswer: (a: PromptAnswer) => void;
}> = ({ state, prompt, meId, secret, onAnswer }) => {
  const hint = prompt.suggestion;
  const [read, setRead] = useState(!secret);
  const [ids, setIds] = useState<string[]>([]);
  const [character, setCharacter] = useState<CharacterId | ''>(hint?.character ?? '');
  const [option, setOption] = useState(hint?.option ?? '');
  const [texts, setTexts] = useState<string[]>(hint?.texts ?? []);
  const { players, characters, options, pass } = prompt;
  // What the Storyteller decides is often about a character or a person: those look the same as everywhere else.
  const characterOptions = Boolean(options?.every((o) => o.id in FACE));
  const folk = options?.filter((o) => byId(state, o.id)) ?? [];
  const words = characterOptions ? [] : options?.filter((o) => !folk.includes(o)) ?? [];
  const picked = options?.find((o) => o.id === option);
  const answer: PromptAnswer = {
    ...(players && { players: ids }), ...(character && { character }), ...(option && { option }), ...(prompt.texts && { texts }),
  };
  const wrong = players?.list.find((o) => ids.includes(o.id) && o.reason);
  const ok = validAnswer(prompt, answer);
  const max = players?.max ?? 0;
  const tap = (id: string) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < max ? [...ids, id] : max === 1 ? [id] : ids);
  const left = (players?.min ?? 0) - ids.length;
  const most = max === 1 ? 'a name' : `${players?.min === max ? '' : 'up to '}${max} names`;
  const names = ids.map((id) => (id === meId ? 'yourself' : byId(state, id)?.name ?? ''));
  const label = !read ? 'First read your task'
    : wrong ? `${wrong.reason}. Tap another name`
    : left > 0 ? `Tap ${ids.length ? `${left} more` : most}`
    : characters && !character ? 'Choose a character'
    : options && !picked ? 'Choose an answer'
    // Big letters are easy to read for a neighbor, and in the morning everybody knows who was killed.
    : secret ? 'That’s my choice'
    : names.length ? `Choose ${listNames(names)}`
    : character ? `Choose the ${charName(character)}`
    : options ? `${prompt.to === 'st' ? 'Decide: ' : ''}${picked?.label}` : 'Done';
  const text = <div className="ct-note"><strong>{prompt.char ? `${FACE[prompt.char]} ` : ''}{prompt.title}</strong><p>{prompt.text}</p>{prompt.note && <p>{prompt.note}</p>}</div>;
  return (
    <>
      {!secret && text}
      {players && (
        <div className="ct-names" data-wait={!read || undefined}>
          {players.list.map((o) => (
            <NameButton
              key={o.id} state={state} player={byId(state, o.id)!} meId={meId} on={ids.includes(o.id)} off={secret ? null : o.reason}
              note={ids.includes(o.id) && players.ordered ? `Number ${ids.indexOf(o.id) + 1}` : undefined} onTap={() => tap(o.id)}
            />
          ))}
        </div>
      )}
      {characters && <PickCharacter list={characters.list} value={character} onPick={setCharacter} />}
      {options && characterOptions && <PickCharacter list={options} value={option} onPick={setOption} />}
      {words.length > 0 && (
        <div className="ct-options" data-many={words.length > 4 || undefined}>
          {words.map((o) => <button key={o.id} type="button" aria-pressed={option === o.id} disabled={Boolean(o.reason)} onClick={() => setOption(o.id)}><b>{o.label}</b>{(o.reason ?? o.detail) && <small>{o.reason ?? o.detail}</small>}</button>)}
        </div>
      )}
      {folk.length > 0 && (
        <div className="ct-names">
          {folk.map((o) => {
            const p = byId(state, o.id)!;
            return <NameButton key={o.id} state={state} player={p} meId={meId} on={option === o.id} off={o.reason} note={o.detail && `${FACE[p.roleId]} ${o.detail}`} onTap={() => setOption(o.id)} />;
          })}
        </div>
      )}
      {prompt.texts?.map((row, i) => (
        <label key={row.label + i} className="ct-field"><span>{row.label}</span><textarea rows={2} maxLength={200} value={texts[i] ?? ''} onChange={(e) => setTexts(texts.map((t, j) => (j === i ? e.target.value : t)))} /></label>
      ))}
      {hint && <p className="ct-fine">The app has already picked something. Change it, or just go on.</p>}
      {/* Always in reach of the thumb, however many names there are. Nothing in it moves while a finger is down. */}
      <div className="ct-dock">
        {pass && <button type="button" className="ct-soft" disabled={!read} onClick={() => onAnswer({ pass: true })}>{pass}</button>}
        {secret && <HoldToSee className={read ? '' : 'is-first'} label={read ? 'Your task' : 'Hold to read your task'} onSeen={() => setRead(true)}>{text}</HoldToSee>}
        <button type="button" className="ct-go" disabled={!read || !ok} onClick={() => onAnswer(answer)}>{label}</button>
      </div>
    </>
  );
};
