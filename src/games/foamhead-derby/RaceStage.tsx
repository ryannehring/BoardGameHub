import React from 'react';
import { DERBY_ART, mascotArt } from './assets';
import { announce, liveText } from './commentary';
import { MASCOTS, MASCOT_IDS } from './data';
import { getPlayer, isFinal } from './engine';
import { CardBack, Confetti, PlayerDot, RaceCardFace, SideBetCard } from './pieces';
import type { LineupBeat, RaceView } from './playback';
import { RaceTrack } from './RaceTrack';
import type { Cheer } from './cheers';
import type { DerbyState, MascotId } from './types';

export const CheerCloud: React.FC<{ cheers: readonly Cheer[] }> = ({ cheers }) => (
  <div className="fd-cheers" aria-hidden="true">
    {cheers.map((c) => (
      <span
        key={c.id}
        data-gone={c.gone || undefined}
        data-left={c.slot > 3 || undefined}
        style={{ '--row': c.slot % 4, '--third': c.slot % 3, '--slip': MASCOTS[c.mascot].color } as React.CSSProperties}
      >
        <img src={mascotArt(c.mascot)} alt="" />
        <b style={{ color: c.color }}>{c.name}</b> Go {MASCOTS[c.mascot].name}!{c.count > 1 && <i key={c.count}>×{c.count}</i>}
      </span>
    ))}
  </div>
);

export interface RaceStageProps {
  state: DerbyState;
  view: RaceView;
  size: 'tv' | 'desk' | 'phone';
  lineup?: LineupBeat | null;
  holder: string | null;
  cheers: readonly Cheer[];
  cheered: Partial<Record<MascotId, number>>;
  mine?: ReadonlySet<MascotId>;
  meId?: string | null;
  onInspect?: (id: MascotId) => void;
}

export const RaceStage: React.FC<RaceStageProps> = ({
  state,
  view,
  size,
  lineup = null,
  holder,
  cheers,
  cheered,
  mine,
  meId,
  onInspect,
}) => {
  const { flip, step, stage } = view;
  const isDealer = flip?.by === 'dealer' || (!flip && state.autoFlip);
  const by = isDealer ? null : getPlayer(state, flip?.by ?? holder ?? state.flipper) ?? state.players[0];
  const who = isDealer ? 'Auto Dealer' : by?.id === meId ? 'You' : by?.name ?? 'Dealer';
  const lifted = stage === 'rise' || stage === 'hold' || stage === 'turn' || stage === 'read';
  const held = stage === 'idle' && state.phase === 'racing' && holder !== null;
  const cardUp = lifted || held;
  const lastBeat = flip?.beats[flip.beats.length - 1] ?? null;
  const call = flip && step && !lifted ? announce(flip, step.beat ? step : { ...step, beat: lastBeat }) : null;
  const last = lifted ? null : flip?.card ?? state.recent[state.recent.length - 1]?.card ?? null;
  const beat = step?.beat;
  const finishPlace = beat?.kind === 'finish' && beat.detail !== 'last' ? beat.after[beat.who[0]]?.podiumPlace ?? 0 : 0;

  let board: React.ReactNode;
  if (lineup === 'title') {
    board = (
      <>
        <strong>{isFinal(state) ? 'The Final!' : `Race ${state.race} of ${state.totalRaces}`}</strong>
        <span>18 cards shuffled — burn 3 face down!</span>
      </>
    );
  } else if (lineup === 'burn3') {
    board = <strong data-tone="big">3… <small>(burn 1)</small></strong>;
  } else if (lineup === 'burn2') {
    board = <strong data-tone="big">2… <small>(burn 2)</small></strong>;
  } else if (lineup === 'burn1') {
    board = <strong data-tone="big">1… <small>(burn 3)</small></strong>;
  } else if (lineup === 'go') {
    board = <strong data-tone="big">GO!</strong>;
  } else if (call) {
    board = (
      <>
        <strong data-tone={call.tone}>{call.text}</strong>
        {call.count && call.count.of > 1 && (
          <span className="fd-count" aria-hidden="true">
            {Array.from({ length: call.count.of }, (_, i) => (
              <i key={i} data-on={i < call.count!.at || undefined}>{i + 1}</i>
            ))}
          </span>
        )}
      </>
    );
  } else if (stage === 'read' && flip) {
    board = (
      <>
        <strong data-tone={flip.card.who === null ? 'good' : undefined}>
          {flip.card.who ? MASCOTS[flip.card.who].name : 'ALL MASCOTS'}
        </strong>
        <span>{liveText(flip.card, flip.before)}</span>
      </>
    );
  } else if (held) {
    board = <strong>{by && <PlayerDot player={by} />} {who} holds it…</strong>;
  } else if (lifted) {
    board = <strong>{by && <PlayerDot player={by} />} {who} flips…</strong>;
  } else if (state.phase === 'racing') {
    board = (
      <>
        <strong>
          {by && <PlayerDot player={by} />} {isDealer ? 'Auto Dealer racing…' : `${who} flips ${state.flipsThisRace ? 'next' : 'first'}`}
        </strong>
        <span>{state.deck.length} left · {state.burned.length} burned</span>
      </>
    );
  } else {
    board = <strong>Race finished!</strong>;
  }

  const fans = Object.fromEntries(
    MASCOT_IDS.map((id) => [id, state.players.filter((p) => p.tickets.some((t) => t.stack === id))])
  );

  return (
    <div className="fd-stage" data-size={size} data-cardup={cardUp || undefined} style={{ '--step': `${step?.ms ?? 450}ms` } as React.CSSProperties}>
      <div className="fd-crowd" data-loud={call?.tone === 'big' || lineup === 'go' || undefined}>
        <img src={DERBY_ART.crowd} alt="" />
        <div className="fd-stage-sidebet">
          <SideBetCard id={state.activeSideBet} yes={view.sideBetYes} compact={size === 'phone'} />
        </div>
        {last && lineup === null && <RaceCardFace key={`${state.flipSeq}-${last.id}`} card={last} brief className="fd-lastcard" />}
        <div className="fd-jumbo" role="status" aria-live="polite">{board}</div>
        <CheerCloud cheers={cheers} />
      </div>

      <RaceTrack
        runners={view.runners}
        foldLevel={view.foldLevel}
        step={step}
        compact={size === 'phone'}
        mine={mine}
        fans={fans}
        cheered={cheered}
        onInspect={onInspect}
      />

      {finishPlace === 1 && (
        <div className="fd-banner" data-place={1} key={`${state.flipSeq}-win`} style={{ '--slip': MASCOTS[beat!.who[0]].color } as React.CSSProperties} aria-hidden="true">
          <Confetti />
          <img src={mascotArt(beat!.who[0])} alt="" />
          <div>
            <strong>{MASCOTS[beat!.who[0]].name} wins!</strong>
            <em>Race continues until 3 mascots finish or DQ.</em>
          </div>
        </div>
      )}

      {cardUp && (
        <div className="fd-cardstage" data-stage={stage} data-held={held || undefined} aria-hidden="true" style={{ '--cardx': 50 } as React.CSSProperties}>
          <div className="fd-flip">
            <CardBack />
            {flip && <RaceCardFace card={flip.card} />}
          </div>
        </div>
      )}
    </div>
  );
};
