import React from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { youFirst } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS, cardTitle, rumorSpec, rumorText } from './data';
import { isFinal, standings } from './engine';
import { PlayerDot, money } from './pieces';
import { walkedOn, type LineupBeat, type OpeningBeat } from './playback';
import { ChampionBoard } from './PayoutShow';
import type { Cheer } from './cheers';
import { someNames, type Crowning } from './payout';
import { CheerCloud } from './RaceStage';
import { Chance } from './SlipStand';
import type { DerbyState, MascotId } from './types';

interface DerbySceneProps {
  state: DerbyState;
  meId: string | null;
  /** The show before the first bet. */
  opening: OpeningBeat | null;
  /** The line-up before a race. Without either, this is the crowning. */
  lineup: LineupBeat | null;
  crowning: Crowning;
  cheers: readonly Cheer[];
  drums: number;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}

const OPENING_TITLE: Record<OpeningBeat, string> = { final: 'The Final', mascots: 'Meet the mascots', news: 'Hot off the press' };

/** Before the first bet: what is at stake, who is running, and what the papers say. */
const Opening: React.FC<{ state: DerbyState; beat: OpeningBeat; meId: string | null }> = ({ state, beat, meId }) => {
  if (beat === 'final') {
    const rows = standings(state);
    const front = rows.filter((p) => p.cash === rows[0].cash);
    return (
      <div className="fd-opening is-final" key={beat}>
        <img src={DERBY_ART.coin} alt="" />
        <div>
          <h2>Everything counts double!</h2>
          <p>{someNames(youFirst(front.map((p) => (p.id === meId ? 'You' : p.name))))} {front.length > 1 ? 'share the lead' : front[0].id === meId ? 'are in front' : 'is in front'} with {money(rows[0].cash)}.</p>
          <em>One good bet can still turn it all around.</em>
        </div>
      </div>
    );
  }
  if (beat === 'mascots') {
    return (
      <ol className="fd-opening is-mascots" key={beat}>
        {MASCOT_IDS.map((id, i) => (
          <li key={id} style={{ '--slip': MASCOTS[id].color, '--i': i } as React.CSSProperties}>
            <img src={mascotArt(id, 'cheer')} alt="" />
            <h3>{MASCOTS[id].name}</h3>
            <p>{MASCOTS[id].form}</p>
            <em>{MASCOTS[id].blurb}</em>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ul className="fd-opening is-news" key={beat}>
      {state.news.map((rumor, i) => {
        const [move, steps] = rumorSpec(rumor);
        return (
          <li key={rumor.mascot} data-good={rumor.good || undefined} style={{ '--slip': MASCOTS[rumor.mascot].color, '--i': i } as React.CSSProperties}>
            <img src={mascotArt(rumor.mascot, rumor.good ? 'cheer' : 'fall')} alt="" />
            <div>
              <p>{rumorText(rumor)}</p>
              <strong>One more {cardTitle({ move, steps })} card in the deck</strong>
              <Chance state={state} id={rumor.mascot} />
            </div>
          </li>
        );
      })}
    </ul>
  );
};

const Lineup: React.FC<{ state: DerbyState; beat: LineupBeat; meId: string | null }> = ({ state, beat, meId }) => {
  const final = isFinal(state) && state.totalRaces > 1;
  const secrets = state.deck.filter((c) => c.by).length;
  const fansOf = (id: MascotId) => state.players.filter((p) => p.slips.some((s) => s.mascot === id));
  const on = beat !== 'title' && beat !== 'go' ? MASCOTS[beat] : null;
  const fans = on ? fansOf(on.id) : [];
  return (
    <div className="fd-lineup" data-beat={on ? 'mascot' : beat} style={{ '--slip': on?.color ?? '#f7c531' } as React.CSSProperties}>
      <div className="fd-lineup-main" key={beat}>
        {on ? (
          <>
            <img src={mascotArt(on.id, 'cheer')} alt="" />
            <div>
              <h2>{on.name}</h2>
              <p>{on.title}</p>
              <em>{on.blurb}</em>
              <span>{fans.length ? <>Bets from {fans.map((p) => <b key={p.id}><PlayerDot player={p} /> {p.id === meId ? 'you' : p.name}</b>)}</> : 'Nobody has bet on this one'}</span>
            </div>
          </>
        ) : beat === 'title' ? (
          <>
            <img src={final ? DERBY_ART.coin : DERBY_ART.envelope} alt="" />
            <div>
              <h2>{final ? 'The Final!' : `Race ${state.race}`}</h2>
              <p>{final ? 'Every bet pays double, and costs double.' : `of ${state.totalRaces}`}</p>
              <em>{secrets} secret {secrets === 1 ? 'card is' : 'cards are'} hiding in the deck. Watch your friends’ faces.</em>
            </div>
          </>
        ) : (
          <div><h2>And they’re off!</h2></div>
        )}
      </div>
      <ol aria-hidden="true">
        {MASCOT_IDS.map((id) => (
          <li key={id} data-on={walkedOn(beat).includes(id) || undefined} style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}>
            <img src={mascotArt(id, beat === 'go' ? 'runa' : 'stand')} alt="" /><b>{MASCOTS[id].name}</b>
          </li>
        ))}
      </ol>
    </div>
  );
};

/** The big moments that get a pop-up: the show before the bets, the line-up before a race, and the champion. They end by themselves. */
export const DerbyScene: React.FC<DerbySceneProps> = ({ state, meId, opening, lineup, crowning, cheers, drums, ...controls }) => {
  const kicker = isFinal(state) && state.totalRaces > 1 ? 'The Final' : `Race ${state.race} of ${state.totalRaces}`;
  if (opening !== null) {
    return (
      <CombatCutsceneModal {...controls} stay kicker={kicker} title={OPENING_TITLE[opening]} accentColor="#f7c531" continueLabel="Place your bets">
        <Opening state={state} beat={opening} meId={meId} />
      </CombatCutsceneModal>
    );
  }
  if (lineup !== null) {
    return (
      <CombatCutsceneModal {...controls} stay kicker={kicker} title="On your marks…" accentColor="#f7c531" continueLabel="Start the race">
        <Lineup state={state} beat={lineup} meId={meId} />
        <CheerCloud cheers={cheers} />
      </CombatCutsceneModal>
    );
  }
  const you = meId !== null && state.winners.includes(meId);
  return (
    <CombatCutsceneModal {...controls} stay kicker="Full time" title={!crowning.crowned ? 'The final count' : you ? 'You are the champion!' : 'We have a champion!'} accentColor="#f7c531" continueLabel="See the prizes">
      <ChampionBoard state={state} meId={meId} crowning={crowning} drums={drums} brief />
    </CombatCutsceneModal>
  );
};
