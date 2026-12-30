import React, { useState } from 'react';
import { PartyDialog } from '../../hub/PartyDialog';
import { cardArt, mascotArt } from './assets';
import {
  MASCOTS,
  MASCOT_IDS,
  MASCOT_PAYOUTS,
  SIDE_BETS,
  SIDE_BET_IDS,
  SIDE_BET_PAYOUTS,
  TIER_NAMES,
} from './data';
import { statusOf } from './tally';
import { money } from './payout';
import type { DerbyState, MascotId, TicketTier } from './types';

/** Inspector popup for a single mascot (lore, default swerve, status, and tickets). */
export const MascotCard: React.FC<{
  id: MascotId;
  state: DerbyState | null;
  onClose: () => void;
}> = ({ id, state, onClose }) => {
  const m = MASCOTS[id];
  const r = state?.runners[id];
  const hideBackers = Boolean(state?.partyMode && state.phase === 'betting');
  const backers = hideBackers
    ? []
    : state?.players.flatMap((p) =>
        p.tickets.filter((t) => t.stack === id).map((t) => ({ p, t }))
      ) ?? [];
  const publicCards = state?.publicDeck.filter((c) => c.who === id) ?? [];

  return (
    <PartyDialog title={`${m.name} — ${m.team}`} onClose={onClose} maxWidth={680} className="fd-pop">
      <div className="fd-mascotcard" style={{ '--slip': m.color } as React.CSSProperties}>
        <img src={mascotArt(id)} alt={m.name} />
        <div>
          <p className="fd-lead">{m.blurb}</p>
          <p>
            <b>{m.form}</b>
            {r && ` ${statusOf(state!.runners, id)}.`}
          </p>
          {publicCards.length > 0 && (
            <>
              <h3>Public cards this race ({publicCards.length})</h3>
              <div className="fd-cardrow">
                {publicCards.map((c) => (
                  <img key={c.id} className="fd-mini-card" src={cardArt(c.artKey)} alt={c.artKey} />
                ))}
              </div>
            </>
          )}
          {backers.length > 0 && (
            <>
              <h3>Who bet on {m.name}</h3>
              <p className="fd-backers">
                {backers.map(({ p, t }) => (
                  <span key={t.id}>
                    {state?.partyMode
                      ? `${p.name}${t.doubled ? ' (×2)' : ''}`
                      : `${p.name} (${TIER_NAMES[t.tier].replace(' Bet', '')}, ${t.risk}${t.doubled ? ', ×2' : ''})`}
                  </span>
                ))}
              </p>
            </>
          )}
        </div>
      </div>
    </PartyDialog>
  );
};

type Tab = 'play' | 'cards' | 'bets';

export const FoamheadDerbyHelpCard: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<Tab>('play');
  return (
    <PartyDialog title="Hot Streak — How to Play" onClose={onClose} maxWidth={820} className="fd-pop">
      <div className="fd-tabs" role="tablist">
        {(
          [
            ['play', 'Rules'],
            ['cards', 'Cards & Track'],
            ['bets', 'Tickets & Side Bets'],
          ] as const
        ).map(([id, text]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {text}
          </button>
        ))}
      </div>

      {tab === 'play' && (
        <div className="fd-rules">
          <ol>
            <li><b>Setup.</b> Everyone starts with $10 and 3 secret cards (4 in a 2-player game). The 4 special-border <em>Recover Then 2</em> starting cards plus random cards are placed face up.</li>
            <li><b>Snake Draft Bets.</b> Draft 2 betting tickets (3 in a 2-player game) from the 4 mascot stacks or YES/NO side bet stacks. Immediately choose <b>Safe</b> or <b>Risky</b>.</li>
            <li><b>Race 3 Twist.</b> In the 3rd and final race, when you draft your final ticket, pick <b>1 ticket to double</b> (negative risky side bets double too!).</li>
            <li><b>Sneak Cards.</b> Everyone secretly adds 1 card (2 in 2p) into the racing deck — always 18 cards total!</li>
            <li><b>Burn 3 &amp; Race.</b> Shuffle, burn 3 cards face down (“3, 2, 1… GO!”), then flip one at a time until 3 mascots finish or DQ.</li>
            <li><b>Payout &amp; Next Race.</b> Pay out tickets (floor $0). Shuffle the existing 18-card racing deck and deal 1 card (2 in 2p) back to each player for the next race.</li>
          </ol>
          <p className="fd-party-note">
            <b>Automatic 9+ Player Party Mode (pp. 28–29):</b> With 9–20 players, there are no hands or card sneaking. All 18 cards start face up (4 starters + 14 random). Everyone simultaneously picks 1 Mascot + YES/NO (doubling one on Race 3) to split pots of <b>$18 (1st)</b>, <b>$12 (2nd)</b>, <b>$6 (3rd)</b>, and <b>$18 (Side Bet)</b> rounded down. Between races, 3 random cards are swapped out for 3 brand-new ones.
          </p>
        </div>
      )}

      {tab === 'cards' && (
        <div className="fd-rules">
          <h3>53 Racing Cards (44 Mascot + 9 Green)</h3>
          <ul>
            <li><b>Number / −2:</b> Move that many spaces in the direction facing. Negative moves opposite.</li>
            <li><b>Star (★):</b> Move to the next star the way facing (can cross finish line; no star ahead = no move).</li>
            <li><b>Fall Down:</b> Lay face down. Fallen mascots only <b>crawl 1 space</b> on any move/star (still swerve!).</li>
            <li><b>Turn Around:</b> Flip facing direction. Positive numbers, stars, and swerve directions reverse!</li>
            <li><b>Swerve Left / Right:</b> Move 1 lane sideways after moving. <b>Gobbler &amp; Hurley</b> swerve right; <b>Dangle &amp; Mum</b> swerve left.</li>
            <li><b>Recover Then N:</b> Stand up &amp; face forward BEFORE moving N spaces.</li>
            <li><b>Green Multi-Cards (9):</b> Affect ALL active mascots simultaneously. <b>No colliding, no finishing</b> (stop on the space before the finish line).</li>
          </ul>
          <h3>Collisions, Disqualifications &amp; Folding</h3>
          <ul>
            <li><b>Collision:</b> Moving into/through a stationary mascot knocks it down. If it’s already fallen → <b>Knockout DQ!</b></li>
            <li><b>Out of Bounds DQ:</b> Moving off the back or side edge, or being under the mat when folded.</li>
            <li><b>Simultaneous DQs:</b> Take the lowest open podium slots; everyone betting on them gets the lower payout.</li>
            <li><b>Deck Empty:</b> Fold the mat forward to the next solid white line (DQ stragglers), reshuffle including burned cards, burn 3 again.</li>
          </ul>
        </div>
      )}

      {tab === 'bets' && (
        <div className="fd-rules">
          <h3>Mascot Tickets (1st / 2nd / 3rd · 4th = $0)</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">Stack</th>
                <th scope="col">Safe</th>
                <th scope="col">Risky</th>
              </tr>
            </thead>
            <tbody>
              {([0, 1, 2] as TicketTier[]).map((tier) => (
                <tr key={tier}>
                  <th scope="row">{TIER_NAMES[tier]}</th>
                  <td>{MASCOT_PAYOUTS[tier].safe.map(money).join(' / ')}</td>
                  <td>{MASCOT_PAYOUTS[tier].risky.map(money).join(' / ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Side Bet Tickets (YES &amp; NO — Right / Wrong)</h3>
          <table>
            <thead>
              <tr>
                <th scope="col">Stack</th>
                <th scope="col">Safe</th>
                <th scope="col">Risky</th>
              </tr>
            </thead>
            <tbody>
              {([0, 1, 2] as TicketTier[]).map((tier) => (
                <tr key={tier}>
                  <th scope="row">{TIER_NAMES[tier]}</th>
                  <td>{SIDE_BET_PAYOUTS[tier].safe.map(money).join(' / ')}</td>
                  <td>{SIDE_BET_PAYOUTS[tier].risky.map(money).join(' / ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>All 12 Side Bet Cards</h3>
          <ul className="fd-rules-sb">
            {SIDE_BET_IDS.map((id) => (
              <li key={id}>
                <b>{SIDE_BETS[id].question}</b>
                {SIDE_BETS[id].note ? ` ${SIDE_BETS[id].note}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
    </PartyDialog>
  );
};
