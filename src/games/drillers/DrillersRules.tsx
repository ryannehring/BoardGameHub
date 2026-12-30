import React from 'react';
import { Fuel, Lock, Pickaxe } from 'lucide-react';
import { CGE_RULES, FLOOR_STRANDED_PENALTY, MILESTONES } from './data';
import { Battery, CreditImg, DroneImg, OreImg, Points } from './DrillerArt';
import { Sheet } from './DrillersSheets';

const SIGNS: readonly [sign: React.ReactNode, text: string][] = [
  [<Points n={2} />, 'Points at the end of the game. The most points win.'],
  [<Battery />, 'A battery. You need one for each advanced card. Using it takes 2 points off the tunnel or barrier it came with.'],
  [<em className="dr-drills"><Pickaxe size={13} /> 2 Drills</em>, 'What it takes to dig this.'],
  [<><OreImg mineral="silver" size={24} /><OreImg mineral="sapphire" size={24} /></>, 'Ore. The pieces in a tunnel lie free as soon as it is dug, for everybody.'],
  [<Fuel size={20} />, 'Fuel. It pays for cards, Moves and Drills.'],
  [<CreditImg size={22} />, 'Credits. You get them for ore, and buy cards with them.'],
  [<DroneImg ready size={26} />, 'A drone. It can sell ore for you, or bring you a card, while you are down in the mine.'],
  [<Lock size={20} />, 'A closed floor. Break the barrier to get there.'],
];

/** All the rules, with the signs first: nobody can guess those. */
export const DrillersRules: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="All the rules" onClose={onClose} wide>
    <div className="dr-rules">
      <h3>What the signs mean</h3>
      <dl>{SIGNS.map(([sign, text]) => <div key={text}><dt>{sign}</dt><dd>{text}</dd></div>)}</dl>

      <h3>1. Dig</h3>
      <p>Do these things as often as you can, in any order:</p>
      <ul>
        <li><b>Use a card</b> in one of two ways. Burn it, and it fills your tank. Or play it: most cards cost fuel then, and bring Moves, Drills or something else.</li>
        <li><b>Pay fuel:</b> {CGE_RULES.defaultMoveFuelCost} for a Move, {CGE_RULES.defaultDrillFuelCost} for a Drill. Once a turn, your digger has an offer of its own.</li>
        <li><b>Drive:</b> one Move takes you one floor up or down.</li>
        <li><b>Dig:</b> one Drill takes one piece of ore on your floor, if there is room in your storage. A tunnel takes as many Drills as it says. A barrier is broken from the floor above it, and you are on the new floor at once.</li>
        <li><b>Send a drone:</b> it sells one piece of ore, or brings you one card from the shop.</li>
        <li><b>Overdrive,</b> once a turn: {CGE_RULES.overdriveFuelGain} fuel at once, but a Damage card goes into your deck.</li>
      </ul>
      <p>Moves and Drills that you do not use are gone at the end of your turn.</p>

      <h3>2. Sell and shop</h3>
      <p>Only if you stop on the Surface. Your tank is filled, and all your drones come back. Then you can:</p>
      <ul>
        <li><b>Sell your ore.</b> The more you sell of one kind, the more the next piece brings, until its row is full.</li>
        <li><b>Buy cards,</b> as many as you like. A new card goes on top of your deck, so you draw it at the end of this turn. A machine does not go into the deck. It stays beside your digger and works all the time.</li>
        <li><b>Get a bigger tank or storage.</b> That is worth points, too.</li>
        <li><b>Remove a card</b> from your deck for {CGE_RULES.surfacePaidRepairCost} credits, once each time.</li>
        <li><b>Put away cards</b> from your hand for {CGE_RULES.surfaceDiscardCardCredits} credits each.</li>
        <li><b>Change the cards in a shop,</b> once a game.</li>
      </ul>

      <h3>3. Keep and draw</h3>
      <p>You keep one card of your hand for free. Each more costs 1 fuel. The others go to your used cards. Then you draw 3. When your deck is empty, your used cards are shuffled into a new one.</p>

      <h3>The track</h3>
      <p>Every tunnel and barrier you dig takes a place on your track, and so does ore for which the market has no room. The track has 10 places for one or two players, and 9 for three or four.</p>
      <ul>
        {MILESTONES.map((m) => <li key={m.id}>The first one to fill <b>{m.progressThreshold} places</b> gets {m.vp} points. Everybody else gets {m.otherPlayersCredits} credits.</li>)}
      </ul>

      <h3>The end</h3>
      <p>When a track is full, or all tunnels are dug, everybody else has one more turn. Then the points are counted:</p>
      <ul>
        <li>everything you dug, and who was first on the track,</li>
        <li>every piece of ore, sold or not: silver and gold 1 point, a sapphire 2, an emerald 3, a ruby 4,</li>
        <li>the cards you bought. Most of the cards you begin with cost you 1 point, and Damage costs 2,</li>
        <li>a bigger tank or storage: 1 point, then 3, then 6,</li>
        <li>1 point for every {CGE_RULES.creditsPerEndgameVP} credits, and 1 if you have never changed the cards in a shop.</li>
      </ul>
      <p>Whoever is still in the mine loses points: {-FLOOR_STRANDED_PENALTY[1]} on Floor 1 or 2, {-FLOOR_STRANDED_PENALTY[3]} on Floor 3, up to {-FLOOR_STRANDED_PENALTY[6]} on Floor 6. After a tie, more credits win, then more fuel.</p>

      <h3>Alone: MAYDAY</h3>
      <p>MAYDAY is a robot digger with rules of its own. In each of its turns it takes a card out of the shop, drives down or breaks the next barrier, digs a tunnel and takes ore. It needs no fuel and buys nothing. Its ore is worth points at once: 1 for silver, up to 5 for a ruby. It wins ties.</p>
    </div>
  </Sheet>
);
