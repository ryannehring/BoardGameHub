import React, { useEffect, useRef, useState } from 'react';
import { Check, Skull, UserX } from 'lucide-react';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { CHARACTERS, SCRIPTS, TEAM_META, TRAVELLER_LIST } from './data';
import { skipPrompt } from './scriptAi';
import {
  byId,
  charName,
  describeStatement,
  displayAlive,
  hasStatus,
  isTraveller,
  living,
  shownAlignment,
  teamOf,
  validAnswer,
} from './scriptCore';
import {
  answerPrompt,
  bishopActive,
  callExile,
  dayAbilities,
  dayOpen,
  executeForMadness,
  exileBlock,
  madnessReason,
  nomineeBlock,
  reminders,
  scriptArtist,
  scriptGiveToken,
  scriptGossip,
  scriptJudge,
  scriptJuggle,
  scriptMatron,
  scriptSavant,
  scriptSlayer,
  storytellerNominate,
  storytellerOverride,
  type DayAbility,
} from './scriptEngine';
import type {
  Alignment,
  BotcGameState,
  CharacterId,
  CharacterTeam,
  PlayerState,
  PromptAnswer,
  ScriptId,
  ScriptPrompt,
  Statement,
} from './types';

type Mutate = (updater: (prev: BotcGameState) => BotcGameState) => void;

const TEAMS: CharacterTeam[] = ['townsfolk', 'outsider', 'minion', 'demon'];

// ── SETUP ──

export const ScriptPicker: React.FC<{ value: ScriptId; onChange: (id: ScriptId) => void }> = ({
  value,
  onChange,
}) => (
  <div className="botc-sp-scripts" role="group" aria-label="Script">
    {Object.values(SCRIPTS).map((s) => (
      <button
        key={s.id}
        type="button"
        aria-pressed={s.id === value}
        className={`botc-sp-script${s.id === value ? ' is-active' : ''}`}
        onClick={() => onChange(s.id)}
      >
        <strong>{s.name}</strong>
        <span>{s.blurb}</span>
      </button>
    ))}
  </div>
);

/** Travellers of this script first, then those of the other two. */
function travellerOrder(scriptId: ScriptId): CharacterId[] {
  const own = SCRIPTS[scriptId].travellers;
  return [...own, ...TRAVELLER_LIST.map((c) => c.id).filter((c) => !own.includes(c))];
}

export const TravellerOptions: React.FC<{ scriptId: ScriptId; taken?: CharacterId[] }> = ({
  scriptId,
  taken = [],
}) => (
  <>
    {travellerOrder(scriptId).map((c) => (
      <option key={c} value={c} disabled={taken.includes(c)}>
        {charName(c)}
        {taken.includes(c) ? ' (taken)' : ''}
      </option>
    ))}
  </>
);

/** Picks the characters of AI Travellers. */
export const TravellerPicker: React.FC<{
  scriptId: ScriptId;
  value: CharacterId[];
  onChange: (ids: CharacterId[]) => void;
  /** Travellers that people already chose */
  taken?: CharacterId[];
}> = ({ scriptId, value, onChange, taken = [] }) => {
  const full = value.length + taken.length >= 5;
  return (
    <div className="botc-sp-travellers">
      <label>
        <span>AI Travellers ({value.length} of 5 at most)</span>
        <select
          value=""
          disabled={full}
          onChange={(e) => e.target.value && onChange([...value, e.target.value as CharacterId])}
        >
          <option value="">{full ? 'No room for more' : 'Add a Traveller…'}</option>
          <TravellerOptions scriptId={scriptId} taken={[...value, ...taken]} />
        </select>
      </label>
      {value.map((c) => (
        <div key={c} className="botc-sp-traveller">
          <span>
            <strong>{charName(c)}</strong> {CHARACTERS[c].ability}
          </span>
          <button
            type="button"
            aria-label={`Remove ${charName(c)}`}
            onClick={() => onChange(value.filter((x) => x !== c))}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
};

// ── PROMPTS ──

const CharacterSelect: React.FC<{
  label: string;
  value: CharacterId | '';
  onChange: (c: CharacterId | '') => void;
  list: { id: string; label: string; reason?: string }[];
}> = ({ label, value, onChange, list }) => (
  <select
    aria-label={label}
    value={value}
    onChange={(e) => onChange(e.target.value as CharacterId | '')}
  >
    <option value="">{label}…</option>
    {[...TEAMS, 'traveller' as const].map((team) => {
      const rows = list.filter((o) => teamOf(o.id as CharacterId) === team);
      return rows.length ? (
        <optgroup key={team} label={TEAM_META[team].label}>
          {rows.map((o) => (
            <option key={o.id} value={o.id} disabled={Boolean(o.reason)}>
              {o.label}
              {o.reason ? ` (${o.reason})` : ''}
            </option>
          ))}
        </optgroup>
      ) : null;
    })}
  </select>
);

const PlayerSelect: React.FC<{
  label: string;
  value: string;
  onChange: (id: string) => void;
  players: PlayerState[];
  why?: (p: PlayerState) => string | null;
}> = ({ label, value, onChange, players, why }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{label}…</option>
    {players.map((p) => {
      const reason = why?.(p);
      return (
        <option key={p.id} value={p.id} disabled={Boolean(reason)}>
          {p.name}
          {reason ? ` (${reason})` : ''}
        </option>
      );
    })}
  </select>
);

export interface PromptPanelProps {
  state: BotcGameState;
  prompt: ScriptPrompt;
  mutate: Mutate;
  /** Players picked so far, when the board is used to choose them too */
  picked?: string[];
  onPicked?: (ids: string[]) => void;
  /** Number keys pick and Enter confirms */
  hotkeys?: boolean;
}

/** Adds or removes a player, keeping to the number the prompt allows. */
export function togglePick(prompt: ScriptPrompt, picked: string[], id: string): string[] {
  const row = prompt.players?.list.find((o) => o.id === id);
  if (!row || row.reason) return picked;
  if (picked.includes(id)) return picked.filter((x) => x !== id);
  const max = prompt.players!.max;
  return picked.length < max ? [...picked, id] : max === 1 ? [id] : picked;
}

/** One decision: players, a character, an option or some text, then Confirm. */
export const PromptPanel: React.FC<PromptPanelProps> = ({
  state,
  prompt,
  mutate,
  picked,
  onPicked,
  hotkeys = false,
}) => {
  const hint = prompt.suggestion;
  const [own, setOwn] = useState<string[]>([]);
  const [character, setCharacter] = useState<CharacterId | ''>('');
  const [option, setOption] = useState(hint?.option ?? '');
  const [texts, setTexts] = useState<string[]>(hint?.texts ?? []);
  const ids = picked ?? own;
  const setIds = onPicked ?? setOwn;
  const answer: PromptAnswer = {
    ...(prompt.players ? { players: ids } : {}),
    ...(character ? { character } : {}),
    ...(option ? { option } : {}),
    ...(prompt.texts ? { texts } : {}),
  };
  const ok = validAnswer(prompt, answer);
  const send = (a: PromptAnswer) => mutate((s) => answerPrompt(s, prompt.id, a));

  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter' && ok && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      send(answer);
    }
    const n = Number(e.key);
    if (!n) return;
    const row = (prompt.players?.list ?? prompt.options ?? [])[n - 1];
    if (!row || row.reason) return;
    if (prompt.players) setIds(togglePick(prompt, ids, row.id));
    else setOption(row.id);
  };
  useEffect(() => {
    if (!hotkeys) return;
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [hotkeys]);

  const many = prompt.players?.list.length ?? 0;
  return (
    <div className="botc-sp-prompt" role="group" aria-label={prompt.title}>
      <h3>{prompt.title}</h3>
      <p>{prompt.text}</p>
      {prompt.note && <p className="botc-sp-note">{prompt.note}</p>}

      {prompt.players && (
        <div className={`botc-target-grid${many > 8 ? ' is-dense' : ''}${many > 12 ? ' is-packed' : ''}`}>
          {prompt.players.list.map((o) => {
            const at = ids.indexOf(o.id);
            const p = byId(state, o.id);
            return (
              <button
                key={o.id}
                type="button"
                disabled={Boolean(o.reason)}
                aria-pressed={at >= 0}
                title={o.reason}
                className={`botc-target-pill${at >= 0 ? ' is-selected' : ''}`}
                onClick={() => setIds(togglePick(prompt, ids, o.id))}
              >
                <span>
                  {at >= 0 && prompt.players!.ordered ? `${at + 1}. ` : ''}
                  {o.label}
                </span>
                {o.reason ? (
                  <small>{o.reason}</small>
                ) : o.id === prompt.to ? (
                  <small>You</small>
                ) : p && !displayAlive(state, p) ? (
                  <Skull size={12} aria-label="dead" />
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {prompt.characters && (
        <CharacterSelect
          label="Choose a character"
          value={character}
          onChange={setCharacter}
          list={prompt.characters.list}
        />
      )}

      {prompt.options && (
        <div className={`botc-sp-options${prompt.options.length > 4 ? ' is-many' : ''}`}>
          {prompt.options.map((o) => (
            <button
              key={o.id}
              type="button"
              disabled={Boolean(o.reason)}
              title={o.reason}
              aria-pressed={option === o.id}
              className={`botc-target-pill${option === o.id ? ' is-selected' : ''}`}
              onClick={() => setOption(o.id)}
            >
              <span>{o.label}</span>
              {(o.reason ?? o.detail) && <small>{o.reason ?? o.detail}</small>}
            </button>
          ))}
        </div>
      )}

      {prompt.texts?.map((row, i) => (
        <label key={i} className="botc-sp-text">
          <span>{row.label}</span>
          <textarea
            rows={2}
            maxLength={200}
            value={texts[i] ?? ''}
            onChange={(e) => setTexts(texts.map((t, j) => (j === i ? e.target.value : t)))}
          />
        </label>
      ))}

      <div className="botc-sp-row">
        {prompt.pass && (
          <button type="button" className="botc-ghost-cta" onClick={() => send({ pass: true })}>
            {prompt.pass}
          </button>
        )}
        <button type="button" className="botc-primary-cta" disabled={!ok} onClick={() => send(answer)}>
          <Check size={15} /> Confirm
          {prompt.players && prompt.players.max > 1 ? ` (${ids.length} of ${prompt.players.max})` : ''}
        </button>
      </div>
      {hint && <p className="botc-sp-hint">The app’s own pick is already chosen.</p>}
    </div>
  );
};

// ── STATEMENTS (Gossip, Artist) ──

const KINDS: { id: Statement['t']; label: string }[] = [
  { id: 'alignment', label: 'A player is good or evil' },
  { id: 'team', label: 'A player is a Townsfolk, Outsider, Minion or Demon' },
  { id: 'character', label: 'A player is a certain character' },
  { id: 'same', label: 'Two players have the same alignment' },
  { id: 'inplay', label: 'A character is in play' },
  { id: 'outsiders', label: 'How many Outsiders are in play' },
  { id: 'impaired', label: 'A player is drunk or poisoned' },
  { id: 'free', label: 'In your own words' },
];

const StatementForm: React.FC<{
  state: BotcGameState;
  action: string;
  question?: boolean;
  onSend: (st: Statement) => void;
}> = ({ state, action, question, onSend }) => {
  const human = state.storytellerMode === 'human';
  const [kind, setKind] = useState<Statement['t']>('alignment');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [c, setC] = useState<CharacterId | ''>('');
  const [align, setAlign] = useState<Alignment>('evil');
  const [team, setTeam] = useState<CharacterTeam>('demon');
  const [n, setN] = useState(0);
  const [text, setText] = useState('');
  const players = state.players;
  const characters = SCRIPTS[state.scriptId].characters.map((x) => ({ id: x.id, label: x.name }));

  let st: Statement | null = null;
  if (kind === 'alignment' && a) st = { t: kind, a, align };
  if (kind === 'team' && a) st = { t: kind, a, team };
  if (kind === 'character' && a && c) st = { t: kind, a, c };
  if (kind === 'same' && a && b && a !== b) st = { t: kind, a, b };
  if (kind === 'inplay' && c) st = { t: kind, c };
  if (kind === 'outsiders') st = { t: kind, n };
  if (kind === 'impaired' && a) st = { t: kind, a };
  if (kind === 'free' && text.trim()) st = { t: kind, text: text.trim() };

  return (
    <div className="botc-sp-form">
      <select aria-label="Kind of statement" value={kind} onChange={(e) => setKind(e.target.value as Statement['t'])}>
        {KINDS.filter((k) => human || k.id !== 'free').map((k) => (
          <option key={k.id} value={k.id}>
            {k.label}
          </option>
        ))}
      </select>
      {['alignment', 'team', 'character', 'same', 'impaired'].includes(kind) && (
        <PlayerSelect label="Choose a player" value={a} onChange={setA} players={players} />
      )}
      {kind === 'same' && (
        <PlayerSelect label="Choose another player" value={b} onChange={setB} players={players.filter((p) => p.id !== a)} />
      )}
      {kind === 'alignment' && (
        <select aria-label="Alignment" value={align} onChange={(e) => setAlign(e.target.value as Alignment)}>
          <option value="good">Good</option>
          <option value="evil">Evil</option>
        </select>
      )}
      {kind === 'team' && (
        <select aria-label="Character type" value={team} onChange={(e) => setTeam(e.target.value as CharacterTeam)}>
          {TEAMS.map((t) => (
            <option key={t} value={t}>
              {TEAM_META[t].label}
            </option>
          ))}
        </select>
      )}
      {(kind === 'character' || kind === 'inplay') && (
        <CharacterSelect label="Choose a character" value={c} onChange={setC} list={characters} />
      )}
      {kind === 'outsiders' && (
        <select aria-label="Number of Outsiders" value={n} onChange={(e) => setN(Number(e.target.value))}>
          {[0, 1, 2, 3, 4].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      )}
      {kind === 'free' && (
        <input type="text" aria-label="Statement" maxLength={160} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <button type="button" className="botc-secondary-cta" disabled={!st} onClick={() => st && onSend(st)}>
        {action}
        {st ? `: “${describeStatement(state, st)}${question ? '?' : ''}”` : ''}
      </button>
    </div>
  );
};

// ── PLAYER PANEL ──

const HINTS: Partial<Record<DayAbility['id'], string>> = {
  slayer: 'Everyone sees this. Anyone may claim it once a game.',
  gossip: 'Everyone sees this. Anyone may claim it once a day.',
  juggler: 'Everyone sees this. Guess up to 5 characters. Only counts on the Juggler’s first day.',
  artist: 'Private, once a game. The app answers yes or no.',
  savant: 'Private, once a day. One statement is true and one is false.',
  token: 'The Beggar can vote once with it, and learns your alignment. You lose your vote.',
  matron: 'Swap up to 3 pairs, once a day.',
  judge: 'Once a game, on somebody else’s nomination.',
};

const AbilityForm: React.FC<{ state: BotcGameState; me: PlayerState; id: DayAbility['id']; mutate: Mutate; done: () => void }> = ({
  state,
  me,
  id,
  mutate,
  done,
}) => {
  const [rows, setRows] = useState<{ id: string; x: string }[]>([{ id: '', x: '' }]);
  const go = (f: (s: BotcGameState) => BotcGameState) => {
    mutate(f);
    done();
  };
  const set = (i: number, patch: Partial<{ id: string; x: string }>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const characters = SCRIPTS[state.scriptId].characters.map((x) => ({ id: x.id, label: x.name }));
  const full = rows.filter((r) => r.id && r.x);
  let form: React.ReactNode = null;
  if (id === 'slayer') {
    form = (
      <div className="botc-sp-form">
        <PlayerSelect
          label="Choose a player"
          value={rows[0].id}
          onChange={(x) => set(0, { id: x })}
          players={state.players}
          why={(p) => (p.alive ? null : 'Dead')}
        />
        <button type="button" className="botc-danger-cta" disabled={!rows[0].id} onClick={() => go((s) => scriptSlayer(s, me.id, rows[0].id))}>
          Shoot
        </button>
      </div>
    );
  } else if (id === 'gossip') {
    form = <StatementForm state={state} action="Say" onSend={(st) => go((s) => scriptGossip(s, me.id, st))} />;
  } else if (id === 'artist') {
    form = <StatementForm state={state} action="Ask" question onSend={(st) => go((s) => scriptArtist(s, me.id, st))} />;
  } else if (id === 'juggler' || id === 'matron') {
    const juggle = id === 'juggler';
    const max = juggle ? 5 : 3;
    form = (
      <div className="botc-sp-form">
        {rows.map((r, i) => (
          <div key={i} className="botc-sp-pair">
            <PlayerSelect label="Player" value={r.id} onChange={(x) => set(i, { id: x })} players={state.players} />
            {juggle ? (
              <CharacterSelect label="Character" value={r.x as CharacterId} onChange={(x) => set(i, { x })} list={characters} />
            ) : (
              <PlayerSelect label="Swaps with" value={r.x} onChange={(x) => set(i, { x })} players={state.players.filter((p) => p.id !== r.id)} />
            )}
          </div>
        ))}
        {rows.length < max && (
          <button type="button" className="botc-ghost-cta" onClick={() => setRows([...rows, { id: '', x: '' }])}>
            Add another
          </button>
        )}
        <button
          type="button"
          className="botc-secondary-cta"
          disabled={!full.length}
          onClick={() =>
            go((s) =>
              juggle
                ? scriptJuggle(s, me.id, full.map((r) => ({ id: r.id, c: r.x as CharacterId })))
                : scriptMatron(s, me.id, full.map((r) => [r.id, r.x] as [string, string]))
            )
          }
        >
          {juggle ? `Juggle ${full.length}` : 'Swap seats'}
        </button>
      </div>
    );
  } else if (id === 'judge') {
    form = (
      <div className="botc-sp-row">
        <button type="button" className="botc-danger-cta" onClick={() => go((s) => scriptJudge(s, me.id, true))}>
          Execute
        </button>
        <button type="button" className="botc-secondary-cta" onClick={() => go((s) => scriptJudge(s, me.id, false))}>
          Spare
        </button>
      </div>
    );
  } else {
    form = (
      <button
        type="button"
        className="botc-secondary-cta"
        onClick={() => go((s) => (id === 'savant' ? scriptSavant(s, me.id) : scriptGiveToken(s, me.id)))}
      >
        {id === 'savant' ? 'Visit the Storyteller' : 'Give it away'}
      </button>
    );
  }
  return (
    <div className="botc-sp-ability">
      <p>{HINTS[id]}</p>
      {form}
    </div>
  );
};

export interface ScriptPlayerPanelProps extends Omit<PromptPanelProps, 'prompt'> {
  me: PlayerState;
}

/** Everything a player can do beyond nominating and voting. */
export const ScriptPlayerPanel: React.FC<ScriptPlayerPanelProps> = ({ me, ...rest }) => {
  const { state, mutate } = rest;
  const [open, setOpen] = useState<string | null>(null);
  const prompt = state.v2!.prompt;
  const night = state.phase === 'night_actions';
  if (state.phase === 'game_over') return null;

  if (prompt?.to === me.id) return <PromptPanel key={prompt.id} {...rest} prompt={prompt} />;
  if (night) {
    return (
      <p className="botc-sp-wait" role="status">
        Night {state.day}. You are asleep. Wait here: the app asks if you have to choose.
      </p>
    );
  }
  if (state.phase === 'night_info') return null;

  const mad = hasStatus(state, me, 'mad');
  const abilities = dayAbilities(state, me);
  const guests = state.players.filter((p) => isTraveller(p) && p.alive);
  const shown = abilities.find((a) => a.id === open && !a.reason);
  return (
    <div className="botc-sp-day">
      {prompt && (
        <p className="botc-sp-wait" role="status">
          {prompt.public ? `Waiting for ${byId(state, prompt.to)?.name}: ${prompt.title}` : 'Waiting for a decision.'}
        </p>
      )}
      {mad && <p className="botc-sp-note">You are mad that you are the {charName(mad.character!)}.</p>}
      {me.roleId === 'beggar' && <p className="botc-sp-hint">Vote tokens: {me.v!.tokens}</p>}
      {abilities.length > 0 && (
        <div className="botc-sp-abilities">
          {abilities.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={Boolean(a.reason)}
              aria-expanded={shown?.id === a.id}
              className={`botc-mini-action-btn${shown?.id === a.id ? ' is-active' : ''}`}
              onClick={() => setOpen(open === a.id ? null : a.id)}
            >
              <span>{a.label}</span>
              {a.reason && <small>{a.reason}</small>}
            </button>
          ))}
        </div>
      )}
      {shown && <AbilityForm key={shown.id} state={state} me={me} id={shown.id} mutate={mutate} done={() => setOpen(null)} />}
      {state.phase === 'day_discussion' && guests.length > 0 && (
        <div className="botc-sp-abilities">
          {guests.map((q) => {
            const reason = exileBlock(state, q);
            return (
              <button
                key={q.id}
                type="button"
                disabled={Boolean(reason)}
                className="botc-mini-action-btn"
                onClick={() => mutate((s) => callExile(s, me.id, q.id))}
              >
                <UserX size={14} />
                <span>
                  Exile {q.name} ({charName(q.roleId)})
                </span>
                {reason && <small>{reason}</small>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/** Alignment, gained ability and the like, under a player's own character. */
export function selfNote(state: BotcGameState, me: PlayerState): string | null {
  if (!state.v2) return null;
  const parts: string[] = [];
  if (me.v!.gained) parts.push(`You have the ${charName(me.v!.gained)} ability: ${CHARACTERS[me.v!.gained].ability}`);
  return parts.join(' ') || null;
}

/** The alignment to print on somebody's own card. */
export const cardAlignment = (state: BotcGameState, me: PlayerState): Alignment =>
  state.v2 ? shownAlignment(me) : CHARACTERS[me.perceivedRoleId].alignment;

// ── STORYTELLER ──

export const ScriptGrimoire: React.FC<{ state: BotcGameState; mutate: Mutate; hotkeys?: boolean }> = ({
  state,
  mutate,
  hotkeys,
}) => {
  const [open, setOpen] = useState<string | null>(null);
  const [sure, setSure] = useState<Alignment | null>(null);
  const v = state.v2!;
  const prompt = v.prompt;
  const waiting = prompt && prompt.to !== 'st' ? byId(state, prompt.to) : null;
  const p = open ? byId(state, open) : undefined;
  const over = state.phase === 'game_over';
  const needs = bishopActive(state) && dayOpen(state) && !state.executionOccurredToday;
  return (
    <div className="botc-sp-grimoire">
      {prompt?.to === 'st' && (
        <PromptPanel key={prompt.id} state={state} prompt={prompt} mutate={mutate} hotkeys={hotkeys} />
      )}
      {waiting && (
        <div className="botc-sp-waiting" role="status">
          <span>
            Waiting for <strong>{waiting.name}</strong>: {prompt!.title}
          </span>
          <button type="button" className="botc-ghost-cta" onClick={() => mutate((s) => (s.v2?.prompt?.id === prompt!.id ? skipPrompt(s) : s))}>
            Choose for them
          </button>
        </div>
      )}
      {needs && (
        <div className="botc-sp-waiting">
          <span>
            The Bishop is in play, so only you nominate.
            {v.bishopNeeds ? ` You still owe ${v.bishopNeeds === 'evil' ? 'an evil' : 'a good'} player today.` : ''}
          </span>
          <PlayerSelect
            label="Nominate a player"
            value=""
            onChange={(id) => id && mutate((s) => storytellerNominate(s, id))}
            players={state.players}
            why={(q) => nomineeBlock(state, q) ?? null}
          />
        </div>
      )}
      <ul className="botc-sp-list">
        {state.players.map((q) => {
          const def = CHARACTERS[q.roleId];
          const tags = reminders(state, q);
          return (
            <li key={q.id}>
              <button
                type="button"
                aria-expanded={open === q.id}
                className={`botc-sp-seat${living(q) ? '' : ' is-dead'}${open === q.id ? ' is-open' : ''}`}
                onClick={() => setOpen(open === q.id ? null : q.id)}
              >
                <span>
                  <strong>{q.name}</strong>{' '}
                  <em style={{ color: TEAM_META[def.team].color }}>{def.name}</em>{' '}
                  {q.alignment !== def.alignment || def.team === 'traveller' ? <em>({q.alignment})</em> : null}
                  {!living(q) && <small> Dead</small>}
                </span>
                {tags.length > 0 && <small>{tags.join(' · ')}</small>}
              </button>
              {p?.id === q.id && !over && (
                <div className="botc-sp-edit">
                  <div className="botc-sandbox-btns">
                    <button type="button" onClick={() => mutate((s) => storytellerOverride(s, { k: 'alive', p: q.id }))}>
                      {living(q) ? 'Kill' : 'Revive'}
                    </button>
                    {(['drunk', 'poisoned'] as const).map((k) => {
                      const on = v.statuses.some((x) => x.playerId === q.id && x.type === k && x.sourceChar === null);
                      return (
                        <button key={k} type="button" aria-pressed={on} onClick={() => mutate((s) => storytellerOverride(s, { k, p: q.id }))}>
                          {on ? `Stop ${k}` : k === 'drunk' ? 'Make drunk' : 'Poison'}
                        </button>
                      );
                    })}
                    <button type="button" onClick={() => mutate((s) => storytellerOverride(s, { k: 'alignment', p: q.id }))}>
                      Make {q.alignment === 'good' ? 'evil' : 'good'}
                    </button>
                    {!q.alive && (
                      <button type="button" onClick={() => mutate((s) => storytellerOverride(s, { k: 'ghost', p: q.id }))}>
                        {q.hasGhostVote ? 'Take vote' : 'Return vote'}
                      </button>
                    )}
                    {dayOpen(state) && !state.executionOccurredToday && !isTraveller(q) && (
                      <button type="button" className="is-danger" onClick={() => mutate((s) => executeForMadness(s, q.id))}>
                        Execute now
                      </button>
                    )}
                  </div>
                  {madnessReason(state, q) && <p className="botc-sp-note">{madnessReason(state, q)}</p>}
                  {!isTraveller(q) && (
                    <CharacterSelect
                      label="Change character"
                      value=""
                      onChange={(c) => c && mutate((s) => storytellerOverride(s, { k: 'character', p: q.id, c }))}
                      list={SCRIPTS[state.scriptId].characters.map((c) => ({ id: c.id, label: c.name }))}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!over && (
        <div className="botc-sp-row">
          {(['good', 'evil'] as Alignment[]).map((align) => (
            <button
              key={align}
              type="button"
              className="botc-ghost-cta"
              onClick={() => {
                if (sure !== align) setSure(align);
                else mutate((s) => storytellerOverride(s, { k: 'win', align }));
              }}
            >
              {sure === align ? `Confirm: ${align} wins` : `End: ${align} wins`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
