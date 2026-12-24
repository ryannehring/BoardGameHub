import React, { useState } from 'react';
import { PartyDialog } from '../../hub/PartyDialog';
import { mascotArt } from './assets';
import {
  HOUSE_CROWD, HUNCH_PAY, LONG_SHOTS, LONG_SHOT_IDS, MASCOTS, MASCOT_IDS, SLIP_LOSS, SLIP_TIERS, START_CASH, TRICKS_PER_MASCOT, TRICK_CROWD,
  cardText, cardTitle,
} from './data';
import { stakes } from './engine';
import { PlayerDot, RaceCardFace, SlipPic, money } from './pieces';
import { ChipLegend, FormChips, RumorLine } from './SlipStand';
import { statusOf } from './RaceTrack';
import type { DerbyState, MascotId, MoveKind, RaceCard, Runners } from './types';

const crowdSteps = (move: MoveKind) => (move === 'pep' ? 3 : move === 'wave' ? 1 : 0);

/** Everything about one mascot: who it is, where it is, its cards and its backers. */
export const MascotCard: React.FC<{
  id: MascotId; state: DerbyState | null; runners: Runners | null; used: readonly RaceCard[]; onClose: () => void;
}> = ({ id, state, runners, used, onClose }) => {
  const m = MASCOTS[id];
  const fans = state?.players.flatMap((p) => p.slips.filter((s) => s.mascot === id).map((s) => ({ p, s }))) ?? [];
  const rumor = state?.news.find((r) => r.mascot === id);
  return (
    <PartyDialog title={`${m.name} ${m.title}`} onClose={onClose} maxWidth={680} className="fd-pop">
      <div className="fd-mascotcard" style={{ '--slip': m.color } as React.CSSProperties}>
        <img src={mascotArt(id, runners?.[id].down ? 'fall' : 'cheer')} alt="" />
        <div>
          <p className="fd-lead">{m.blurb}</p>
          <p><b>{m.form}</b>{runners && ` ${statusOf(runners, id)}.`}</p>
          {rumor && <RumorLine rumor={rumor} />}
          <h3>{m.name}’s cards</h3>
          <FormChips id={id} news={state?.news} used={used} />
          <ChipLegend />
          <p className="fd-fine">{used.length > 0 ? 'Crossed-out cards have been played. ' : ''}Secret cards come on top of these.</p>
          {fans.length > 0 && <><h3>Who has bet on {m.name}</h3><p className="fd-backers">{fans.map(({ p, s }) => <span key={s.id}><PlayerDot player={p} /> {p.name}, {money(s.first * stakes(state!))}</span>)}</p></>}
        </div>
      </div>
    </PartyDialog>
  );
};

type Tab = 'play' | 'cards' | 'bets';

export const FoamheadDerbyHelpCard: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<Tab>('play');
  return (
    <PartyDialog title="How to play" onClose={onClose} maxWidth={760} className="fd-pop">
      <div className="fd-tabs" role="tablist">
        {([['play', 'The game'], ['cards', 'Cards'], ['bets', 'Bets']] as const).map(([id, text]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{text}</button>
        ))}
      </div>
      {tab === 'play' && (
        <div className="fd-rules">
          <ol>
            <li><b>Bet.</b> Everyone starts with {money(START_CASH)}. Take turns picking betting slips, there and back again. Whoever has the least money picks first, and a tie is drawn. You get two slips a race, or three with up to three players. Two on the same mascot is fine.</li>
            <li><b>Cheat.</b> Secretly choose one of your three trick cards. It is shuffled into the deck, near the top. With up to three players you hold four and sneak in two.</li>
            <li><b>Race.</b> Take turns flipping the top card and watch what it does. The race ends when two mascots have crossed the line.</li>
            <li><b>Point the finger.</b> Whose secret card was that? Each right guess pays {money(HUNCH_PAY)}. Your own card pays you {money(HUNCH_PAY)} for everybody it fools. Cards that never came up pay nothing. Nobody is asked with two players: you would know.</li>
            <li><b>Get paid.</b> Bets on first and second place pay out. Every other bet costs {money(SLIP_LOSS)}. You can never drop below $0.</li>
          </ol>
          <p>There are three races. The last one, the Final, pays double and costs double. The most money wins.</p>
          <h3>On the track</h3>
          <ul>
            <li>A mascot on the ground spends its next run getting up.</li>
            <li>A dizzy mascot does its next run the wrong way, then turns round. Running into the back wall knocks it over.</li>
            <li>A barge knocks over everybody on the spaces it runs through, but not a mascot it starts next to.</li>
            <li>Once a race, on your turn to flip, you can peek at the card first. Then flip it, or bury it at the bottom and flip the next one.</li>
            <li>When a mascot finishes, its cards leave the deck.</li>
            <li>Two mascots over the line at once? The photo finish draws who was first.</li>
            <li>If the deck runs out, everyone gets up, the cards are reshuffled, and every run is 1 longer.</li>
          </ul>
        </div>
      )}
      {tab === 'cards' && (
        <div className="fd-rules">
          <h3>In the deck every race</h3>
          {MASCOT_IDS.map((id) => <p key={id} className="fd-formrow"><img src={mascotArt(id)} alt="" /><b>{MASCOTS[id].name}</b> <FormChips id={id} /></p>)}
          <ChipLegend />
          <p>Plus {HOUSE_CROWD.map((move) => cardTitle({ move, steps: 0 })).join(' and ')}. And before every race there is news: one mascot gets an extra run card, another an extra trip card.</p>
          <h3>Secret trick cards</h3>
          <p>For each mascot: {TRICKS_PER_MASCOT.map(([move, steps]) => cardTitle({ move, steps })).join(', ')}. And two each of these, for everybody:</p>
          <div className="fd-cardrow">
            {[...new Set(TRICK_CROWD)].map((move) => <RaceCardFace key={move} card={{ move, who: null, steps: crowdSteps(move) }} />)}
          </div>
          <p>If two mascots share last place, a Pep Talk moves both. A Switcheroo needs one clear first and one clear last.</p>
          <h3>What each card does</h3>
          <ul>
            {(['run', 'slip', 'spin', 'shove'] as const).map((move) => {
              const card = { move, who: 'lefty' as const, steps: move === 'run' ? 3 : 2 };
              return <li key={move}><b>{cardTitle(card)}.</b> {cardText(card)}</li>;
            })}
          </ul>
        </div>
      )}
      {tab === 'bets' && (
        <div className="fd-rules">
          <h3>On a mascot</h3>
          <p>Each mascot has four slips. You always take the best one left.</p>
          <table>
            <thead><tr><th scope="col">Slip</th><th scope="col">1st</th><th scope="col">2nd</th><th scope="col">Else</th></tr></thead>
            <tbody>{SLIP_TIERS.map(([a, b], i) => <tr key={a}><th scope="row">{['Best', 'Next', 'Third', 'Last'][i]}</th><td>{money(a)}</td><td>{money(b)}</td><td>{money(-SLIP_LOSS)}</td></tr>)}</tbody>
          </table>
          <h3>Long shots</h3>
          <p>Two or three are on offer each race. There is one slip of each. What happens after somebody has won still counts, until the race is over.</p>
          <ul className="fd-shotlist">
            {LONG_SHOT_IDS.map((id) => <li key={id}><SlipPic slip={{ mascot: null, longShot: id }} /><span><b>{LONG_SHOTS[id].name}</b> pays {money(LONG_SHOTS[id].pays)} if {LONG_SHOTS[id].when}. That happens in {LONG_SHOTS[id].chance}% of all races.</span></li>)}
          </ul>
        </div>
      )}
    </PartyDialog>
  );
};
