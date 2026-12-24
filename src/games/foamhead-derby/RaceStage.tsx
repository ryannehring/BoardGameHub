import React from 'react';
import { DERBY_ART, mascotArt, spaceX } from './assets';
import { announce, liveText } from './commentary';
import { MASCOTS, MASCOT_IDS, cardTitle } from './data';
import { getPlayer, isFinal } from './engine';
import { someNames } from './payout';
import { CardBack, Confetti, PlayerDot, RaceCardFace } from './pieces';
import { walkedOn, type LineupBeat, type RaceView } from './playback';
import { isDecided } from './race';
import { RaceTrack } from './RaceTrack';
import type { Cheer } from './cheers';
import type { DerbyState, FlipRecord, MascotId, Runners } from './types';

/** Cheers from everyone's phones, popping up in the crowd. */
export const CheerCloud: React.FC<{ cheers: readonly Cheer[] }> = ({ cheers }) => (
  <div className="fd-cheers" aria-hidden="true">
    {cheers.map((c) => (
      <span key={c.id} data-gone={c.gone || undefined} data-left={c.slot > 3 || undefined} style={{ '--row': c.slot % 4, '--third': c.slot % 3, '--slip': MASCOTS[c.mascot].color } as React.CSSProperties}>
        <img src={mascotArt(c.mascot, 'cheer')} alt="" />
        <b style={{ color: c.color }}>{c.name}</b> Go {MASCOTS[c.mascot].name}!{c.count > 1 && <i key={c.count}>×{c.count}</i>}
      </span>
    ))}
  </div>
);

/** The Wave goes through the whole stand: the picture in strips, up and down one after another. */
const STRIPS = 28;
const CrowdWave: React.FC = () => (
  <span className="fd-crowdwave" aria-hidden="true">
    {Array.from({ length: STRIPS }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties}><img src={DERBY_ART.crowd} alt="" /></i>)}
  </span>
);

/** Where the card turns over, in percent of the width: in the middle, or wherever it hides nobody who is still running. */
function cardSpot(runners: Runners): number {
  const running = MASCOT_IDS.filter((id) => runners[id].place === null).map((id) => spaceX(runners[id].space));
  const room = (x: number) => Math.min(...running.map((r) => Math.abs(r - x)));
  const spots = [50, 42, 58, 34, 66, 26, 74, 18, 82];
  return spots.find((x) => room(x) >= 15) ?? spots.reduce((best, x) => (room(x) > room(best) + 0.5 ? x : best));
}

/** What a run was worth when this card was played: the state may already be in the next overtime. */
export const sprintOf = (state: DerbyState, flip: FlipRecord) => state.facts.overtime - (flip.beats.some((b) => b.kind === 'overtime') ? 1 : 0);

export interface RaceStageProps {
  state: DerbyState;
  view: RaceView;
  size: 'tv' | 'desk' | 'phone';
  /** The mascots are walking on. */
  lineup?: LineupBeat | null;
  /** The player holding the next card up for a drumroll, if any. */
  holder: string | null;
  cheers: readonly Cheer[];
  cheered: Partial<Record<MascotId, number>>;
  mine?: ReadonlySet<MascotId>;
  /** The player this screen belongs to, called "You" on it. */
  meId?: string | null;
  onInspect?: (id: MascotId) => void;
}

/** Crowd, scoreboard, turf, and the card everyone is waiting for. */
export const RaceStage: React.FC<RaceStageProps> = ({ state, view, size, lineup = null, holder, cheers, cheered, mine, meId, onInspect }) => {
  const { flip, step, stage } = view;
  const by = getPlayer(state, flip?.by ?? holder ?? state.flipper) ?? state.players[0];
  const you = by.id === meId;
  const who = you ? 'You' : by.name;
  const verb = (one: string, other: string) => (you ? one : other);
  const fansOf = (id: MascotId) => state.players.filter((p) => p.slips.some((s) => s.mascot === id));
  const fans = Object.fromEntries(MASCOT_IDS.map((id) => [id, fansOf(id)]));
  const idle = stage === 'idle' && state.phase === 'racing';
  const lifted = stage === 'rise' || stage === 'hold' || stage === 'turn' || stage === 'read';
  const held = idle && holder !== null;
  const peeking = idle && state.peeking;
  const cardUp = lifted || held || peeking;
  const lastBeat = flip?.beats[flip.beats.length - 1] ?? null;
  const call = flip && step && !lifted ? announce(flip, step.beat ? step : { ...step, beat: lastBeat }) : null;
  const last = lifted ? null : flip?.card ?? state.recent[state.recent.length - 1]?.card ?? null;
  const left = state.deck.length;
  const beat = step?.beat;
  // Three can cross the line on the same card. Only the first two pay, and only they get a banner.
  const finish = beat?.kind === 'finish' ? beat.after[beat.who[0]]!.place! : 0;
  const place = finish <= 2 ? finish : 0;

  const dot = <PlayerDot player={by} />;
  let board: React.ReactNode;
  if (lineup === 'title') board = <><strong>{isFinal(state) && state.totalRaces > 1 ? 'The Final!' : `Race ${state.race} of ${state.totalRaces}`}</strong><span>{isFinal(state) && state.totalRaces > 1 ? 'Everything counts double.' : 'On your marks…'}</span></>;
  else if (lineup === 'go') board = <strong data-tone="big">And they’re off!</strong>;
  else if (lineup) board = <><strong>{MASCOTS[lineup].name}</strong><span>{MASCOTS[lineup].title}</span></>;
  else if (call) {
    board = (
      <>
        <strong data-tone={call.tone}>{call.text}</strong>
        {call.count && call.count.of > 1 && (
          <span className="fd-count" aria-hidden="true">
            {Array.from({ length: call.count.of }, (_, i) => <i key={i} data-on={i < call.count!.at || undefined}>{i + 1}</i>)}
          </span>
        )}
      </>
    );
  } else if (stage === 'read' && flip) {
    board = (
      <>
        <strong data-tone={flip.card.by ? 'bad' : undefined}>{flip.card.by ? 'A secret card!' : `${flip.card.who ? `${MASCOTS[flip.card.who].name}: ` : ''}${cardTitle(flip.card)}`}</strong>
        <span>{liveText(flip.card, flip.before, sprintOf(state, flip))}</span>
      </>
    );
  } else if (held) board = <strong>{dot} {who} {verb('are', 'is')} holding it…</strong>;
  else if (lifted) board = <strong>{dot} {flip?.peeked ? `${who} ${verb('know', 'knows')} what it is…` : `${who} ${verb('flip', 'flips')}…`}</strong>;
  else if (peeking) board = <><strong>{dot} {who} {verb('are', 'is')} peeking…</strong><span>Flip it, or bury it at the bottom?</span></>;
  else if (state.phase === 'racing' && state.buried) board = <><strong data-tone="bad">{dot} {who} buried a card!</strong><span>Now comes the one after it.</span></>;
  else if (state.phase === 'racing') {
    board = (
      <>
        <strong>{dot} {who} {verb('flip', 'flips')} {state.flipsThisRace ? 'next' : 'first'}</strong>
        <span>{left} {left === 1 ? 'card' : 'cards'} left in the deck</span>
      </>
    );
  } else board = <strong>And that’s the race!</strong>;

  const wave = flip?.card.move === 'wave' && beat?.kind === 'hop';
  const roar = MASCOT_IDS.reduce((n, id) => n + (cheered[id] ?? 0), 0);
  // Whoever holds this phone comes first, and is never one of the “others”.
  const backers = place ? [...fansOf(beat!.who[0])].sort((a, b) => Number(b.id === meId) - Number(a.id === meId)).map((p) => (p.id === meId ? 'you' : p.name)) : [];
  return (
    <div className="fd-stage" data-size={size} data-cardup={cardUp || undefined} style={{ '--step': `${step?.ms ?? 500}ms` } as React.CSSProperties}>
      <div className="fd-crowd" data-loud={call?.tone === 'big' || lineup === 'go' || undefined} data-cheer={roar ? roar % 2 : undefined}>
        <img src={DERBY_ART.crowd} alt="" />
        {wave && <CrowdWave />}
        {last && lineup === null && <RaceCardFace key={`${state.flipSeq}-${last.id}`} card={last} brief className="fd-lastcard" />}
        <div className="fd-jumbo" role="status" aria-live="polite">{board}</div>
        <CheerCloud cheers={cheers} />
      </div>
      <RaceTrack
        runners={view.runners}
        step={step}
        here={walkedOn(lineup)}
        walking={lineup !== null}
        compact={size === 'phone'}
        mine={mine}
        fans={fans}
        cheered={cheered}
        wave={wave}
        onInspect={onInspect}
      />
      {place > 0 && (
        <div className="fd-banner" data-place={place} key={`${state.flipSeq}-${place}`} style={{ '--slip': MASCOTS[beat!.who[0]].color } as React.CSSProperties} aria-hidden="true">
          {place === 1 && <Confetti />}
          <img src={mascotArt(beat!.who[0], 'cheer')} alt="" />
          <div>
            <strong>{MASCOTS[beat!.who[0]].name} {place === 1 ? 'wins!' : 'takes second!'}</strong>
            <span>{backers.length ? `Good news for ${someNames(backers)}!` : 'And nobody bet on it!'}</span>
            {place === 1 && !isDecided(state.runners) && <em>The race goes on for second place</em>}
          </div>
        </div>
      )}
      {idle && state.buried && !held && <div className="fd-burying" aria-hidden="true"><CardBack /></div>}
      {cardUp && (
        <div className="fd-cardstage" data-stage={stage} data-held={held || undefined} data-peek={(peeking && !held) || undefined} aria-hidden="true"
          style={{ '--cardx': size === 'phone' ? 50 : cardSpot(view.runners) } as React.CSSProperties}>
          <div className="fd-flip">
            <CardBack />
            {flip && <RaceCardFace card={flip.card} />}
            {flip?.card.by && <em className="fd-stamp">Sneaked in!</em>}
          </div>
          {peeking && !held && <img className="fd-spy" src={DERBY_ART.binoculars} alt="" />}
        </div>
      )}
    </div>
  );
};
