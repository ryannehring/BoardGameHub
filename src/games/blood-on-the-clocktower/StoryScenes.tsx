import React from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { BOTC_ASSETS } from './assets';
import { revealOrder } from './board';
import { FACE, TEAM_WORDS } from './help';
import { dayName, SCENE_NAME } from './now';
import { animalOf, TEAM_TOKEN } from './pieces';
import { byId, charName, teamOf } from './scriptCore';
import { captionOf, whyOver, winTitle, type Story } from './story';
import { fateOf } from './truth';
import { Awards } from './EndStory';
import type { BotcGameState, PlayerState, StoryEvent } from './types';

const { tokens } = BOTC_ASSETS;

/** The square at night, behind every scene. */
const Square: React.FC = () => <img className="ct-backdrop" src={BOTC_ASSETS.cover} alt="" />;

const Mover: React.FC<{ player: PlayerState | undefined; meId: string | null; className?: string; shroud?: boolean; children?: React.ReactNode }> = ({ player, meId, className = '', shroud, children }) => (
  <figure className={`ct-mover ${className}`} data-who={player ? undefined : 'nobody'}>
    <i aria-hidden="true">{player ? animalOf(player) : '?'}</i>
    {shroud && <img className="ct-cloth" src={tokens.shroud} alt="" />}
    {children}
    <figcaption>{!player ? '\u00a0' : player.id === meId ? 'You' : player.name}</figcaption>
  </figure>
);

// ---- Morning ----

/**
 * One window for everybody. In the morning they open one by one, and everybody sees at once whose stays shut.
 */
const Morning: React.FC<{ e: Extract<StoryEvent, { kind: 'dawn' }>; step: string; state: BotcGameState; meId: string | null }> = ({ e, step, state, meId }) => {
  const at = Number(step.split('-')[1]);
  const found = step.startsWith('dead-') ? e.died.slice(0, at + 1) : step.startsWith('back-') || step === 'few' ? e.died : [];
  const back = step.startsWith('back-') ? e.back.slice(0, at + 1) : step === 'few' ? e.back : [];
  const awake = step !== 'sunrise';
  const now = step.startsWith('dead-') ? e.died[at] : step.startsWith('back-') ? e.back[at] : null;
  const n = state.players.length;
  return (
    <div className="ct-morning" data-step={step.split('-')[0]}>
      <Square />
      <div className="ct-sunlight" aria-hidden="true" />
      <ul style={{ '--cols': n > 14 ? 8 : n > 10 ? 7 : n > 6 ? Math.ceil(n / 2) : n } as React.CSSProperties} data-rows={n > 14 ? 3 : n > 6 ? 2 : 1}>
        {state.players.map((p, i) => {
          const dies = e.died.includes(p.id);
          const returns = e.back.includes(p.id);
          const secret = (dies && !found.includes(p.id)) || (returns && !back.includes(p.id));
          const gone = e.after.dead.includes(p.id);
          return (
            <li key={p.id} data-open={(awake && !secret) || undefined} data-dead={gone || undefined} data-now={p.id === now || undefined} style={{ '--i': i / n } as React.CSSProperties}>
              <span>
                <i aria-hidden="true">{animalOf(p)}</i>
                {dies && <img className="ct-cloth" src={tokens.shroud} alt="" />}
                {gone && !dies && <u aria-hidden="true">🕯️</u>}
                <s /><s />
              </span>
              <b>{p.id === meId ? 'You' : p.name}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// ---- Execution ----

const Scaffold: React.FC<{ e: Extract<StoryEvent, { kind: 'execution' }>; step: string; state: BotcGameState; meId: string | null }> = ({ e, step, state, meId }) => {
  const died = step === 'fate' && e.outcome !== 'lives';
  const player = byId(state, step === 'virgin' ? e.byId : e.whoId);
  return (
    <div className="ct-scaffold" data-step={step} data-lives={(step === 'fate' && e.outcome === 'lives') || undefined}>
      <Square />
      <div className="ct-gloom" aria-hidden="true" />
      <div className="ct-platform">
        <div className="ct-shadow" aria-hidden="true">
          <i>{player ? animalOf(player) : '?'}</i>
          <svg viewBox="0 0 100 44"><path d="M20 44C7 34 3 17 12 1c2 15 12 25 28 31l-4 12ZM80 44c13-10 17-27 8-43-2 15-12 25-28 31l4 12Z" /></svg>
        </div>
        <img src={BOTC_ASSETS.platform} alt="" />
        <u aria-hidden="true" /><u aria-hidden="true" />
        <Mover player={player} meId={meId} shroud={died} />
      </div>
    </div>
  );
};

// ---- A shot, and a curse ----

const LIMBS = 'M9 3C2 7 5 16 13 22 26 31 32 40 32 50S26 69 13 78C5 84 2 93 9 97';

/** The string is a wide “<” that is squeezed flat while nobody pulls it. */
const Shot: React.FC<{ e: Extract<StoryEvent, { kind: 'shot' }>; step: string; state: BotcGameState; meId: string | null }> = ({ e, step, state, meId }) => (
  <div className="ct-shot" data-step={step} data-hit={e.hit || undefined}>
    <Square />
    <div className="ct-gloom" aria-hidden="true" />
    <Mover player={byId(state, e.byId)} meId={meId} className="is-shooter" />
    <svg className="ct-bow" viewBox="0 0 40 100" fill="none" strokeLinecap="round" aria-hidden="true">
      <path className="is-string is-dark" d="M5 9-21 50 5 91" /><path className="is-string" d="M5 9-21 50 5 91" />
      <path d={LIMBS} stroke="#2c1408" strokeWidth="8.4" /><path d={LIMBS} stroke="#c07f3c" strokeWidth="5" /><path d="M32 42V58" stroke="#5d2418" strokeWidth="9" />
    </svg>
    <svg className="ct-arrow" viewBox="0 0 88 24" fill="none" strokeLinecap="round" aria-hidden="true">
      <path d="M4 12H74" stroke="#f0dcae" strokeWidth="3.6" /><path d="M69 3 87 12 69 21 73 12Z" fill="#eef3f8" /><path d="M3 12 11 4M3 12 11 20M10 12 18 4M10 12 18 20" stroke="#d8473f" strokeWidth="3.6" />
    </svg>
    <Mover key={step === 'draw' ? 'who' : 'them'} player={step === 'draw' ? undefined : byId(state, e.whoId)} meId={meId} className="is-target" shroud={step === 'hit' && e.hit} />
  </div>
);

const Curse: React.FC<{ e: Extract<StoryEvent, { kind: 'cursed' }>; step: string; state: BotcGameState; meId: string | null }> = ({ e, step, state, meId }) => (
  <div className="ct-curse" data-step={step}>
    <Square />
    <div className="ct-gloom" aria-hidden="true" />
    <span className="ct-swirl" aria-hidden="true" />
    <Mover player={byId(state, e.whoId)} meId={meId} shroud={step === 'dead'} />
  </div>
);

function picture(e: StoryEvent, step: string, state: BotcGameState, meId: string | null): React.ReactNode {
  switch (e.kind) {
    case 'dawn': return <Morning e={e} step={step} state={state} meId={meId} />;
    case 'execution': return <Scaffold e={e} step={step} state={state} meId={meId} />;
    case 'shot': return <Shot e={e} step={step} state={state} meId={meId} />;
    case 'cursed': return <Curse e={e} step={step} state={state} meId={meId} />;
    default: return null;
  }
}

const SCENE_COLOR: Partial<Record<StoryEvent['kind'], string>> = { dawn: '#f7b955', execution: '#e0564f', shot: '#e9a13b', cursed: '#b47cf0' };

interface StageProps { story: Story; state: BotcGameState; meId: string | null; phones: boolean }

/** The big moments. They run by themselves, at the same pace on every screen. */
export const StoryScene: React.FC<StageProps & { peekBoard: boolean; onTogglePeek: () => void; onDisableCutscenes: () => void }> = ({ story, state, meId, phones, ...controls }) => {
  const e = story.event!;
  const words = captionOf(e, story.step, state, meId, phones);
  return (
    <CombatCutsceneModal
      {...controls}
      className="ct-cinema"
      stay
      kicker={`${dayName(e.day, false)} · ${SCENE_NAME[e.kind]}`}
      title={words.title}
      subtitle={words.text ?? '\u00a0'}
      accentColor={SCENE_COLOR[e.kind] ?? '#f0c56a'}
      continueLabel="Skip"
      onClose={story.skip}
    >
      <div className="ct-stage" key={e.id}>{picture(e, story.step, state, meId)}</div>
    </CombatCutsceneModal>
  );
};

/** The same scene on a phone, for whoever can’t see the TV. Only the picture: the bar at the top has the words. */
export const PhoneScene: React.FC<StageProps> = ({ story, state, meId }) => {
  const e = story.event!;
  const show = picture(e, story.step, state, meId);
  return show ? <section className="ct-phonescene"><div className="ct-stage" key={e.id}>{show}</div></section> : null;
};

// ---- The end ----

/** Who was who, one card after the other, the Demon last. `tv`: next to the board, without the awards. They come with the next page. */
export const WhoWasWho: React.FC<{ story: Story; state: BotcGameState; meId: string | null; children?: React.ReactNode; tv?: boolean }> = ({ story, state, meId, children, tv }) => {
  const step = story.busy ? story.step : 'done';
  const good = state.winner === 'good';
  // On a phone, the winners go to the top as soon as everybody has been shown.
  const ranked = revealOrder(state);
  const order = tv || story.busy ? ranked : [...ranked.filter((p) => p.alignment === state.winner), ...ranked.filter((p) => p.alignment !== state.winner)];
  const shown = step === 'hush' || step === 'winner' ? 0 : step.startsWith('role-') ? Number(step.slice(5)) + 1 : order.length;
  return (
    <section className="ct-final" data-step={step} data-winner={state.winner} aria-label="The end">
      <header aria-live="polite">
        <div className="ct-flip" data-open={step !== 'hush' || undefined}>
          <span className="is-front"><img src={good ? tokens.townsfolk : tokens.demon} alt="" /></span><span className="is-back">?</span>
        </div>
        <div>
          {step === 'hush' ? <><h2>The game is over</h2><p>Who was who?</p></> : <><h2>{winTitle(state.winner)}</h2><p>{whyOver(state, meId)}</p></>}
        </div>
      </header>
      <ul>
        {order.map((p, i) => {
          // The order gives the Demon away, so nobody’s name is here before their character is.
          if (i >= shown) return <li key={p.id} aria-hidden="true"><i>?</i><b>…</b></li>;
          const fate = fateOf(state, p, meId);
          return (
            <li key={p.id} data-open data-team={teamOf(p.roleId)}>
              <i aria-hidden="true">{animalOf(p)}</i>
              <span><b>{p.id === meId ? 'You' : p.name}</b>{fate && <small>{fate}</small>}</span>
              <strong><i aria-hidden="true">{FACE[p.roleId]}</i> {charName(p.roleId)}<em>{TEAM_WORDS[teamOf(p.roleId)].one}</em></strong>
              <img src={TEAM_TOKEN[teamOf(p.roleId)]} alt="" />
            </li>
          );
        })}
      </ul>
      {!tv && <div className="ct-prizes" data-soon={step !== 'done' || undefined}><Awards state={state} meId={meId} /></div>}
      {children && <footer data-soon={step !== 'done' || undefined}>{children}</footer>}
    </section>
  );
};
