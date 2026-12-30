import React from 'react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { COB_CUTOUT_ASSETS } from '../cobCutoutAssets';
import { circularDieDistance, count, describeTile, getShieldWorkerCost, getShipLoad } from '../cobEngine';
import { ShieldIcon } from '../CobExpansions';
import { DieFaceSvg, GoodsCrateBadge, HexTileSvg, SilverlingTokenIcon, WorkerTokenIcon } from '../CobIcons';
import { goodsWord, SHIELD_META } from '../data';
import { waysTo } from '../moves';
import { canBuyTile } from '../turnWords';
import type { CobGameState, CobPlayerState, GoodsColor, HexTile } from '../types';
import type { RoundAnimState } from '../useCobShow';
import { DEPOT_NUMBERS, type DepotNumber, type TileSource } from '../viewHelpers';

/** The name below a tile. Long words may break at a good place. */
export const tileLabel = (tile: HexTile): string =>
  describeTile(tile)
    .replace(/(house|tower|shop)$/i, '\u00AD$1')
    .replace(/Architecture/g, 'Archi\u00ADtecture')
    .replace(/Recruitment/g, 'Re\u00ADcruit\u00ADment')
    .replace(/Navigation/g, 'Navi\u00ADgation')
    .replace(/Carpenters'/g, "Car\u00ADpen\u00ADters'")
    .replace(/Innkeepers/g, 'Inn\u00ADkeepers')
    .replace(/Husbandry/g, 'Hus\u00ADbandry')
    .replace(/Cathedral/g, 'Ca\u00ADthedral')
    .replace(/Influence/g, 'In\u00ADfluence')
    .replace(/Menagerie/g, 'Me\u00ADna\u00ADgerie');

/** A tile with its name, large enough to read and to hit with a finger. */
export const TileButton: React.FC<{
  tile: HexTile;
  label: string;
  onClick: (e: React.MouseEvent) => void;
  look?: 'glow' | 'dim';
  pressed?: boolean;
}> = ({ tile, label, onClick, look, pressed }) => (
  <button type="button" className="cob-tile" data-look={look} aria-pressed={pressed} aria-label={label} title={label} onClick={onClick}>
    <span data-glide={tile.id}><HexTileSvg tile={tile} label={false} /></span>
    <small>{tileLabel(tile)}</small>
  </button>
);

/** What this depot costs the player now, for the cheaper one of the two dice. */
const Price: React.FC<{ state: CobGameState; me: CobPlayerState; depot: DepotNumber }> = ({ state, me, depot }) => {
  const [way] = waysTo(state, me, depot, 'depot');
  if (!way || !state.depots[depot].tiles.length) return null;
  const { tool, workers } = way;
  if (tool.value === null) return <em className="cob-price" data-ok>free</em>;
  if (!workers) return <em className="cob-price" data-ok><i>✓</i> {tool.id === 'white_die' ? 'white' : 'your'} {tool.value}</em>;
  return (
    <em className="cob-price" data-far={workers > me.workers || undefined} title={`It costs ${count(workers, 'worker')}`}>
      <WorkerTokenIcon size={18} title="Workers" /> {workers}
    </em>
  );
};

interface CobDepotsProps {
  state: CobGameState;
  /** Whoever chooses here now, or null. */
  chooser: CobPlayerState | null;
  setup: SetupChoreographyResult;
  roundAnim: RoundAnimState | null;
  onTile: (from: TileSource, tile: HexTile) => void;
  onGoods: (color: GoodsColor) => void;
  onLoad: (depot: DepotNumber) => void;
  onShield: (depot: DepotNumber, shieldId: string) => void;
}

/** The six depots: a tile for whoever has the number, and goods for the ships. */
export const CobDepots: React.FC<CobDepotsProps> = ({ state, chooser, setup, roundAnim, onTile, onGoods, onLoad, onShield }) => {
  const pending = chooser ? state.pending : null;
  const takes = pending?.type === 'building_take_tile' ? pending.allowedCategories : null;
  const ship = pending?.type === 'ship_choose_depot' ? pending : null;
  return (
    <section className="cob-depots" data-players={state.players.length} aria-label="The six depots">
      {DEPOT_NUMBERS.map((n) => {
        const { tiles, goods, shields = [] } = state.depots[n];
        const arriving = roundAnim?.whiteDie === n ? roundAnim : null;
        const onItsWay = arriving && arriving.stage !== 'landed' ? arriving.good : null;
        const kinds = [...new Set(goods.map((g) => g.colorIndex))];
        const inReach = ship && goods.length > 0 && (ship.firstDepotChosen === undefined || circularDieDistance(ship.firstDepotChosen, n) === 1);
        const loads = inReach && chooser && getShipLoad(chooser, goods).fits.length > 0;
        return (
          <div
            key={n}
            className={`cob-depot ${setup.waveClass('depots', 'drop')}`}
            data-look={arriving && arriving.stage !== 'rolling' ? 'arriving' : loads ? 'ship' : undefined}
            style={setup.itemStyle('depots', n - 1, 70)}
          >
            <header>
              <DieFaceSvg value={n} color="#fbf3dc" size={26} />
              <b>Depot {n}</b>
              {chooser && <Price state={state} me={chooser} depot={n} />}
            </header>
            <div className="cob-depot-tiles">
              {tiles.map((tile) => (
                <TileButton
                  key={tile.id} tile={tile} label={`${describeTile(tile)} in depot ${n}`} onClick={() => onTile(n, tile)}
                  look={takes ? (takes.includes(tile.category) ? 'glow' : 'dim') : undefined}
                />
              ))}
              {tiles.length === 0 && <span className="cob-none">No tiles left</span>}
            </div>
            <footer data-cob-depot-goods={n} data-glide-spot={`depot_${n}`}>
              {kinds.map((c) => {
                const here = goods.filter((g) => g.colorIndex === c && g !== onItsWay && g.id !== onItsWay?.id).length;
                const landed = arriving?.stage === 'landed' && arriving.good?.colorIndex === c;
                return (
                  <button
                    key={c} type="button" className={`cob-crate${landed ? ' cob-good-landed' : ''}`} style={here ? undefined : { visibility: 'hidden' }}
                    aria-label={`${goodsWord(c, here)} in depot ${n}`} onClick={() => onGoods(c)}
                  >
                    <GoodsCrateBadge colorIndex={c} count={here > 1 ? here : undefined} size={26} />
                  </button>
                );
              })}
              {shields.map((s) => {
                const cost = chooser ? getShieldWorkerCost(state, chooser.id, n) : null;
                return (
                  <button
                    key={s.id} type="button" className="cob-shield-btn" data-ready={(cost !== null && chooser && chooser.workers >= cost) || undefined}
                    aria-label={`Shield ${SHIELD_META[s.kind].name} in depot ${n}`} title={`Shield: ${SHIELD_META[s.kind].name}`} onClick={() => onShield(n, s.id)}
                  >
                    <span data-glide={s.id}><ShieldIcon shield={s} size={26} /></span>
                  </button>
                );
              })}
              {loads ? <button type="button" className="cob-btn-brass cob-load" aria-label={`Load the goods of depot ${n}`} onClick={() => onLoad(n)}>Load</button> : inReach ? <span className="cob-none">No room</span> : null}
            </footer>
          </div>
        );
      })}
    </section>
  );
};

/** Tiles for silver, without a die. */
export const CobMarket: React.FC<{
  state: CobGameState;
  chooser: CobPlayerState | null;
  setup: SetupChoreographyResult;
  onTile: (from: TileSource, tile: HexTile) => void;
  onAbout: () => void;
}> = ({ state, chooser, setup, onTile, onAbout }) => {
  const inns = state.innStack ?? [];
  const inn = inns.at(-1);
  const open = chooser !== null && !state.pending && canBuyTile(state, chooser);
  const says = !chooser || state.pending ? null
    : chooser.boughtBlackMarketThisTurn ? 'Bought this turn'
    : open ? 'You can buy one'
    : chooser.silverlings < 2 ? `You have ${chooser.silverlings} silver` : null;
  return (
    <section className={`cob-parchment-panel cob-market ${setup.waveClass('depots', 'drop')}`} data-open={open || undefined} style={setup.itemStyle('depots', 6, 70)} aria-label="Black Market">
      <button type="button" className="cob-market-head" onClick={onAbout} aria-label="Black Market: what is it?">
        <img src={COB_CUTOUT_ASSETS.tokens.hexBackBlack} alt="" />
        <span>
          <b>Black Market</b>
          <small><SilverlingTokenIcon size={16} /> 2 silver, no die{says ? ` · ${says}` : ''}</small>
        </span>
      </button>
      <div className="cob-market-tiles">
        {state.blackDepot.map((tile) => <TileButton key={tile.id} tile={tile} label={`${describeTile(tile)} in the Black Market`} onClick={() => onTile('black', tile)} />)}
        {state.blackDepot.length === 0 && <span className="cob-none">Sold out until the next phase</span>}
        {inn && (
          <div className="cob-market-inn">
            <TileButton tile={inn} label={`Inn, one of ${inns.length}`} onClick={() => onTile('inn', inn)} />
            <small>{count(inns.length, 'inn')} left</small>
          </div>
        )}
      </div>
    </section>
  );
};
