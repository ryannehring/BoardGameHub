import React from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { youFirst } from '../../hub/words';
import { DERBY_ART, mascotArt } from './assets';
import { MASCOTS, MASCOT_IDS } from './data';
import { isFinal, standings } from './engine';
import { CardBack, SideBetCard, money } from './pieces';
import type { LineupBeat, OpeningBeat } from './playback';
import { ChampionBoard } from './PayoutShow';
import type { Cheer } from './cheers';
import { someNames, type Crowning } from './payout';
import { CheerCloud } from './RaceStage';
import type { DerbyState } from './types';

interface DerbySceneProps {
  state: DerbyState;
  meId: string | null;
  opening: OpeningBeat | null;
  lineup: LineupBeat | null;
  crowning: Crowning;
  cheers: readonly Cheer[];
  drums: number;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}

const OPENING_TITLE: Record<OpeningBeat, string> = {
  final: 'The Final Race',
  mascots: 'Meet the Mascots',
  sidebet: 'This Race’s Side Bet',
};

const Opening: React.FC<{ state: DerbyState; beat: OpeningBeat; meId: string | null }> = ({ state, beat, meId }) => {
  if (beat === 'final') {
    const rows = standings(state);
    const front = rows.filter((p) => p.cash === rows[0].cash);
    return (
      <div className="fd-opening is-final" key={beat}>
        <img src={DERBY_ART.coin} alt="" />
        <div>
          <h2>Pick ONE ticket to double!</h2>
          <p>
            {someNames(youFirst(front.map((p) => (p.id === meId ? 'You' : p.name))))}{' '}
            {front.length > 1 ? 'share the lead' : front[0].id === meId ? 'lead' : 'leads'} with {money(rows[0].cash)}.
          </p>
          <em>Negative risky side-bet penalties double too!</em>
        </div>
      </div>
    );
  }
  if (beat === 'mascots') {
    return (
      <ol className="fd-opening is-mascots" key={beat}>
        {MASCOT_IDS.map((id, i) => (
          <li key={id} style={{ '--slip': MASCOTS[id].color, '--i': i } as React.CSSProperties}>
            <img src={mascotArt(id)} alt={MASCOTS[id].name} />
            <h3>{MASCOTS[id].name}</h3>
            <p>{MASCOTS[id].form}</p>
            <em>{MASCOTS[id].team}</em>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className="fd-opening is-sidebet" key={beat}>
      <SideBetCard id={state.activeSideBet} yes={false} />
    </div>
  );
};

const Lineup: React.FC<{ state: DerbyState; beat: LineupBeat }> = ({ state, beat }) => {
  const burned = beat === 'burn3' ? 1 : beat === 'burn2' ? 2 : beat === 'burn1' || beat === 'go' ? 3 : 0;
  return (
    <div className="fd-lineup" data-beat={beat}>
      <div className="fd-lineup-main" key={beat}>
        <div className="fd-burn-cards">
          {[0, 1, 2].map((i) => (
            <span key={i} className="fd-burn-slot" data-burned={i < burned || undefined}>
              <CardBack />
            </span>
          ))}
        </div>
        <div>
          <h2>
            {beat === 'title'
              ? isFinal(state) ? 'The Final!' : `Race ${state.race}`
              : beat === 'burn3'
              ? '3…'
              : beat === 'burn2'
              ? '2…'
              : beat === 'burn1'
              ? '1…'
              : 'GO!'}
          </h2>
          <p>
            {beat === 'title'
              ? '18 cards in the deck — burning 3 face down.'
              : beat === 'go'
              ? state.autoFlip
                ? 'Auto Dealer is flipping!'
                : 'Flip the first card!'
              : `Burning card #${burned} face down…`}
          </p>
        </div>
      </div>
    </div>
  );
};

export const DerbyScene: React.FC<DerbySceneProps> = ({
  state,
  meId,
  opening,
  lineup,
  crowning,
  cheers,
  drums,
  ...controls
}) => {
  const kicker = isFinal(state) ? 'The Final' : `Race ${state.race} of ${state.totalRaces}`;
  if (opening !== null) {
    return (
      <CombatCutsceneModal
        {...controls}
        stay
        kicker={kicker}
        title={OPENING_TITLE[opening]}
        accentColor="#f7c531"
        continueLabel="Place your bets"
      >
        <Opening state={state} beat={opening} meId={meId} />
      </CombatCutsceneModal>
    );
  }
  if (lineup !== null) {
    return (
      <CombatCutsceneModal
        {...controls}
        stay
        kicker={kicker}
        title="3, 2, 1… GO!"
        accentColor="#f7c531"
        continueLabel="Start the race"
      >
        <Lineup state={state} beat={lineup} />
        <CheerCloud cheers={cheers} />
      </CombatCutsceneModal>
    );
  }
  const you = meId !== null && state.winners.includes(meId);
  return (
    <CombatCutsceneModal
      {...controls}
      stay
      kicker="Full time"
      title={!crowning.crowned ? 'Final count' : you ? 'You win!' : 'We have a champion!'}
      accentColor="#f7c531"
      continueLabel="See life outcomes"
    >
      <ChampionBoard state={state} meId={meId} crowning={crowning} drums={drums} brief />
    </CombatCutsceneModal>
  );
};
