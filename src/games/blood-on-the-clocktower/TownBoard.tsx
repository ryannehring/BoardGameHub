import React, { useEffect, useRef, useState } from 'react';
import { Moon } from 'lucide-react';
import { BOTC_ASSETS } from './assets';
import type { Board, Seat } from './board';
import { animalOf } from './pieces';
import { isNightPhase } from './scriptCore';
import { signed } from './story';
import type { BotcGameState, PublicSpeechEntry, Whisper } from './types';

/* The town square is a big clock. Everybody has a seat on its rim, and the long hand counts the votes. */

// ---- Who is talking ----

/** Long enough to read it out loud. */
const readingMs = (text: string) => Math.min(7000, 2600 + 36 * text.length);

/** What somebody has just told the town, one after the other. `wait`: something more important is going on. */
export function useSpeech(state: BotcGameState | null, wait: boolean): PublicSpeechEntry | null {
  const count = state?.speeches.length ?? 0;
  const seed = state?.seed ?? -1;
  const [told, setTold] = useState({ seed, count });
  // A screen that has just joined does not hear yesterday’s talk again, and nobody talks at night.
  const late = Boolean(state) && (isNightPhase(state!) || state!.phase === 'game_over') && told.count < count;
  const fresh = told.seed !== seed || told.count > count || late;
  if (fresh) setTold({ seed, count });
  const at = Math.max(told.count, count - 3);
  const now = !fresh && !wait && at < count ? state!.speeches[at] : null;
  const id = now?.id;
  useEffect(() => {
    if (!now) return;
    const timer = window.setTimeout(() => setTold({ seed, count: at + 1 }), readingMs(now.text));
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return now;
}

/** Long enough to see from whom to whom it goes. */
const WHISPER_MS = 4200;

/** A secret message that has just been sent. Everybody may see it fly, one after the other. */
export function useWhisper(state: BotcGameState | null, wait: boolean): Whisper | null {
  const list = state?.whispers ?? [];
  const seed = state?.seed ?? -1;
  const [told, setTold] = useState({ seed, count: list.length });
  const late = Boolean(state) && (isNightPhase(state!) || state!.phase === 'game_over') && told.count < list.length;
  if (told.seed !== seed || told.count > list.length || late) setTold({ seed, count: list.length });
  const now = told.seed === seed && !late && !wait ? list[told.count] ?? null : null;
  const id = now?.id;
  const next = told.count + 1;
  useEffect(() => {
    if (id === undefined) return;
    const timer = window.setTimeout(() => setTold({ seed, count: next }), WHISPER_MS);
    return () => window.clearTimeout(timer);
  }, [id, seed, next]);
  return now;
}

// ---- The hands ----

/** Turns the short way round, so the hand never spins back past twelve. */
function useTurn(target: number | null): number {
  const at = useRef(0);
  if (target !== null) at.current += ((((target - at.current) % 360) + 540) % 360) - 180;
  return at.current;
}

const Hands: React.FC<{ hour: number | null; minute: number | null }> = ({ hour, minute }) => {
  const [short, long] = [useTurn(hour), useTurn(minute)];
  return (
    <svg className="ct-hands" viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="ctBrass" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#8a5a17" /><stop offset=".45" stopColor="#ffe6a3" /><stop offset="1" stopColor="#a06d1f" /></linearGradient>
        <linearGradient id="ctIron" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#1b1620" /><stop offset=".45" stopColor="#8d8499" /><stop offset="1" stopColor="#241d2b" /></linearGradient>
      </defs>
      <circle r="38" fill="none" stroke="url(#ctBrass)" strokeWidth="2.6" />
      <g className="ct-hand" data-on={hour !== null || undefined} style={{ transform: `rotate(${short}deg)` }}>
        <path d="M-2.2-36V-46C-8-48-7-56 0-61 7-56 8-48 2.2-46V-36Z" fill="url(#ctIron)" stroke="#0a070d" strokeWidth="1" />
      </g>
      <g className="ct-hand is-long" data-on={minute !== null || undefined} style={{ transform: `rotate(${long}deg)` }}>
        <path d="M-2.3-36V-59L-6.4-57.5 0-74 6.4-57.5 2.3-59V-36Z" fill="url(#ctBrass)" stroke="#3a2205" strokeWidth="1" strokeLinejoin="round" />
        <circle cy="-47" r="4.6" fill="url(#ctBrass)" stroke="#3a2205" strokeWidth="1" />
      </g>
    </svg>
  );
};

// ---- The board ----

const Label: React.FC<{ seat: Seat; away: boolean; me: boolean }> = ({ seat: s, away, me }) => (
  <span className="ct-label">
    <b>{me ? 'You' : s.player.name}{s.player.sub ? <i role="img" aria-label="the computer plays for them">🤖</i> : away && <Moon size="0.85em" aria-label="phone asleep" />}</b>
    {s.role && <em data-team={s.role.real ? s.role.team : undefined}>{s.role.real ? <><i aria-hidden="true">{s.role.face}</i> {s.role.name}</> : `Says: ${s.role.name}`}</em>}
    {s.block ? <small data-red="">About to die</small> : s.dead && <small>{s.ghost ? 'Dead, 1 vote left' : 'Dead'}</small>}
  </span>
);

export const TownBoard: React.FC<{
  board: Board;
  meId: string | null;
  away?: ReadonlySet<string>;
  speech?: PublicSpeechEntry | null;
  whisper?: Whisper | null;
  onInspect?: (id: string) => void;
}> = ({ board, meId, away, speech, whisper, onInspect }) => {
  const { seats, face } = board;
  const [from, to] = [seats.find((s) => s.player.id === whisper?.from), seats.find((s) => s.player.id === whisper?.to)];
  const spot = (s: Seat, name: string) => ({ [`--x${name}`]: Math.sin((s.angle * Math.PI) / 180).toFixed(4), [`--y${name}`]: (-Math.cos((s.angle * Math.PI) / 180)).toFixed(4) });
  const speaker = speech && seats.find((s) => s.player.id === speech.playerId);
  const long = Math.max(...face.big.split(' ').map((w) => w.length));
  return (
    <div className="ct-square" data-night={board.night || undefined} data-opening={board.opening ?? undefined} data-crowd={seats.length > 15 ? 'packed' : seats.length > 11 ? 'full' : seats.length > 8 ? 'many' : undefined}>
      <img className="ct-clock" src={BOTC_ASSETS.townSquareBoard} alt="" />
      <div className="ct-dark" aria-hidden="true" />
      <Hands hour={board.hour} minute={board.minute} />
      <div className="ct-face" data-tone={face.tone} data-long={long > 9 ? 'very' : long > 6 ? '' : undefined}>
        <div key={`${face.icon}${face.big}${face.small}`}>
          {face.icon && <i aria-hidden="true">{face.icon}</i>}
          <b>{face.big}</b>
          {face.small && <span>{face.small}</span>}
        </div>
      </div>
      {speaker && <span className="ct-tail" key={`${speech.id}-tail`} style={{ rotate: `${speaker.angle}deg` }} aria-hidden="true"><i /></span>}
      <ul aria-label="Town square" style={{ '--n': seats.length } as React.CSSProperties}>
        {seats.map((s, i) => {
          const [x, y] = [Math.sin((s.angle * Math.PI) / 180), -Math.cos((s.angle * Math.PI) / 180)];
          const token = (
            <>
              <i aria-hidden="true">{s.role?.real && s.role.team !== 'traveller' && s.glow !== 'speaks' ? s.role.face : animalOf(s.player)}</i>
              {s.dead && !s.open && <img className="ct-shroud" src={BOTC_ASSETS.tokens.shroud} alt="" />}
              {s.role && (!s.role.real || s.role.team === 'traveller') && <span className="ct-mark is-claim" aria-hidden="true">{s.role.face}</span>}
              {s.ghost && <img className="ct-mark is-ghost" src={BOTC_ASSETS.tokens.ghostVote} alt="" />}
              {s.block && <img className="ct-mark is-rope" src={BOTC_ASSETS.tokens.gallows} alt="" />}
              {s.hand === 'up' && (
                <span className="ct-mark is-vote" role="img" aria-label={s.weight === 1 ? 'voted yes' : `voted yes, and it counts as ${signed(s.weight)}`} data-odd={s.weight === 1 ? undefined : s.weight < 0 ? 'less' : 'more'}>
                  ✋{s.weight !== 1 && <b>{signed(s.weight)}</b>}
                </span>
              )}
              {board.night && !s.dead && <span className="ct-mark is-sleep" aria-hidden="true">💤</span>}
            </>
          );
          return (
            <li
              key={s.player.id}
              data-side={Math.abs(x) < 0.24 ? 'mid' : x > 0 ? 'right' : 'left'} data-low={y > 0 || undefined}
              // Two seats side by side at the bottom: their names move apart a little.
              data-lean={Math.abs(x) < 0.24 && Math.abs(x) > 0.05 ? (x > 0 ? 'right' : 'left') : undefined}
              data-dead={(s.dead && !s.open) || undefined} data-block={s.block || undefined} data-glow={s.glow ?? undefined} data-here={s.here || undefined}
              data-hand={s.hand ?? undefined} data-me={s.player.id === meId || undefined} data-team={s.role?.real ? s.role.team : undefined}
              style={{ '--x': x.toFixed(4), '--y': y.toFixed(4), '--i': i } as React.CSSProperties}
            >
              {onInspect
                ? <button type="button" className="ct-seat" aria-label={`Look at ${s.player.name}`} onClick={() => onInspect(s.player.id)}>{token}</button>
                : <span className="ct-seat">{token}</span>}
              {board.opening === 'deal' && <span className="ct-dealt" aria-hidden="true">?</span>}
              <Label seat={s} away={Boolean(away?.has(s.player.id))} me={s.player.id === meId} />
            </li>
          );
        })}
      </ul>
      {whisper && from && to && (
        <div className="ct-post" key={whisper.id} style={{ ...spot(from, '1'), ...spot(to, '2') } as React.CSSProperties}>
          <i aria-hidden="true">💌</i>
          <p>🤫 <b>{from.player.id === meId ? 'You' : from.player.name}</b> {from.player.id === meId ? 'whisper' : 'whispers'} to <b>{to.player.id === meId ? 'you' : to.player.name}</b></p>
        </div>
      )}
      {speaker && (
        <blockquote className="ct-bubble" key={speech.id}>
          <footer><i aria-hidden="true">{animalOf(speaker.player)}</i> {speaker.player.name}</footer>
          <p>{speech.text}</p>
        </blockquote>
      )}
    </div>
  );
};
