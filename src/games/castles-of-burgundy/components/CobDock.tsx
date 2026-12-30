import React from 'react';
import { useFreshScreen } from '../../../hub/partyCoach';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { count, describeTile } from '../cobEngine';
import { DieFaceSvg, GoodsCrateBadge, SilverlingTokenIcon, WorkerTokenIcon } from '../CobIcons';
import { goodsWord } from '../data';
import type { CobGameState, CobPlayerState, GoodsColor, PlayerDie } from '../types';
import { TileButton } from './CobDepots';

const goodsPronoun = (color: GoodsColor, n: number) => (n === 1 || color === 3 || color === 4 || color === 5 ? 'it' : 'them');

export interface DockAction { id: string; label: React.ReactNode; onClick: () => void; /** The one that moves the game on. */ go?: boolean }

interface CobDockProps {
  state: CobGameState;
  /** Whose things these are. */
  player: CobPlayerState;
  /** "Your" on a device of one's own. */
  whose: string;
  /** Stored tiles that can be placed right now, by their place in the storage. */
  fitting: ReadonlySet<number>;
  /** Goods that can be sold right now without a worker. */
  selling: ReadonlySet<GoodsColor>;
  picked: number | null;
  /** The picked tile lies on a space already, and only the price is still open. */
  marked: boolean;
  actions: readonly DockAction[];
  /** Above the actions: "Tap a tile above, or". */
  hint: string;
  /** Instead of the actions: "Max is playing". */
  idle: string;
  /** Changes whenever the buttons change, so that a second tap does not press the next one. */
  beat: string;
  diceKey: string | null;
  setup: SetupChoreographyResult;
  onDie: (die: PlayerDie) => void;
  onStored: (index: number, at: number) => void;
  onGoods: (color: GoodsColor) => void;
  onSupply: (kind: 'worker' | 'silverling') => void;
}

/** What a player has in front of them: dice, stored tiles, goods, workers and silver, and what to do next. */
export const CobDock: React.FC<CobDockProps> = ({
  state, player, whose, fitting, selling, picked, marked, actions, hint, idle, beat, diceKey, setup, onDie, onStored, onGoods, onSupply,
}) => {
  const fresh = useFreshScreen(beat, 600);
  const load = state.log.find((e) => e.by === player.id && e.depot);
  const own = whose === 'Your';
  return (
    <section className="cob-dock" data-marked={marked || undefined} aria-label={`${whose} dice, tiles and goods`}>
      <h3 data-for="dice">{whose} dice</h3>
      <div className={`cob-dice ${setup.waveClass('dice', 'drop')}`} style={setup.itemStyle('dice', 2, 90)}>
        {player.dice.map((die, i) => (
          <button key={die.id} type="button" className="cob-die" aria-label={`${whose} ${die.value}${die.used ? ', used' : ''}`} onClick={() => onDie(die)}>
            <DieFaceSvg value={setup.isAnimating ? 1 : die.value} color={player.color} size={42} used={die.used} rollKey={diceKey} durationMs={820} delayMs={i * 110} />
          </button>
        ))}
      </div>
      <div className="cob-supplies">
        <button type="button" onClick={() => onSupply('worker')} aria-label={`${count(player.workers, 'worker')}: what are they for?`}><WorkerTokenIcon size={22} title="Workers" /><b>{player.workers}</b><span>{player.workers === 1 ? 'worker' : 'workers'}</span></button>
        <button type="button" onClick={() => onSupply('silverling')} aria-label={`${player.silverlings} silver: what is it for?`}><SilverlingTokenIcon size={20} title="Silver" /><b>{player.silverlings}</b><span>silver</span></button>
      </div>
      <div className="cob-actions" {...fresh}>
        {hint && <p>{hint}</p>}
        {actions.map((a) => <button key={a.id} type="button" className={a.go ? 'cob-btn-burgundy' : 'cob-btn-brass'} onClick={a.onClick}>{a.label}</button>)}
        {actions.length === 0 && idle && <p>{idle}</p>}
      </div>
      <h3 data-for="storage">{whose} storage</h3>
      <div className={`cob-storage ${setup.waveClass('estates', 'slide')}`} style={setup.itemStyle('estates', 0, 85)} data-many={player.storage.length > 3 || undefined}>
        {player.storage.map((tile, i) => (tile ? (
          <TileButton
            key={tile.id} tile={tile} label={`${describeTile(tile)} in ${own ? 'your' : `${whose}`} storage`} onClick={(e) => onStored(i, e.timeStamp)}
            look={fitting.has(i) ? 'glow' : undefined} pressed={picked === i}
          />
        ) : (
          <span key={`empty_${i}`} className="cob-slot"><img src={COB_CUTOUT_ASSETS.tokens.hexBackStandard} alt="Free place for a tile" /></span>
        )))}
      </div>
      <h3 data-for="goods">{whose} goods</h3>
      <div className={`cob-goods ${setup.waveClass('estates', 'slide')}`} style={setup.itemStyle('estates', 1, 85)}>
        {player.goodsStorage.map((g) => (
          <button key={g.colorIndex} type="button" data-look={selling.has(g.colorIndex) ? 'glow' : undefined} onClick={() => onGoods(g.colorIndex)} aria-label={`${goodsWord(g.colorIndex, g.count)}, worth ${g.count * state.players.length} points when ${own ? `you sell ${goodsPronoun(g.colorIndex, g.count)}` : 'sold'}`}>
            <span data-glide={`${player.id}-${g.colorIndex}-${g.count}`} data-glide-from={load ? `depot_${load.depot}` : undefined}><GoodsCrateBadge colorIndex={g.colorIndex} count={g.count > 1 ? g.count : undefined} size={36} /></span>
            <small>+{g.count * state.players.length}</small>
          </button>
        ))}
        {player.goodsStorage.length === 0 && <span className="cob-none">No goods yet</span>}
      </div>
    </section>
  );
};
