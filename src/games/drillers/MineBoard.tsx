import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Check, Hammer, Lock, Pickaxe } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { fit } from '../../hub/words';
import { MINERAL_INFO, MINERAL_ORDER } from './data';
import { Battery, CreditImg, DiggerImg, OreImg, Points } from './DrillerArt';
import { amount, getActivePlayer, getDigTargets, getDrives, getMineralSellPrice, placeName } from './engine';
import { pieces, targetText, tileGains } from './tell';
import type { BarrierTile, CorridorTile, DrillerPlayer, DrillersState, MineFloor } from './types';

/** Room above and below the floor that the board scrolls to. */
const MARGIN_PX = 8;

interface MineBoardProps {
  state: DrillersState;
  /** The player at this device, or null. */
  me: DrillerPlayer | null;
  /** It is this player's turn to dig. */
  digging: boolean;
  nameOf: (player: DrillerPlayer) => string;
  /** A scene covers the board. */
  hold: boolean;
  setup: SetupChoreographyResult;
  /** Also asked for when it is not possible: then the player learns why. */
  onDrive: (way: 'up' | 'down') => void;
  onTake: (floor: number, index: number) => void;
  onDig: (tile: CorridorTile) => void;
  onBreak: (tile: BarrierTile) => void;
  onMarket: () => void;
  onHint: (text: string) => void;
}

/** The mine from above to below: the Surface with the market, and six floors. */
export const MineBoard: React.FC<MineBoardProps> = ({ state, me, digging, nameOf, hold, setup, onDrive, onTake, onDig, onBreak, onMarket, onHint }) => {
  const { players, floors, log, turn, seed } = state;
  const frame = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  useGlide(board, seed, { hold });

  const active = getActivePlayer(state);
  const seller = me ?? active;
  const digger = digging ? me : null;
  const targets = digger ? getDigTargets(state) : null;
  const ways = digger ? getDrives(state) : null;
  /** The way that is closed next. The floors below it only show that they are there. */
  const closed = floors.find((f) => !f.revealed);
  const last = log.find((e) => e.moment?.kind === 'tunnel' || e.moment?.kind === 'barrier');
  const newTile = last?.moment && 'tileId' in last.moment && last.turn > turn - players.length ? last.moment.tileId : null;

  // The floor where something happens is in sight, and the one below it as well if there is room.
  const seen = useRef(false);
  useEffect(() => {
    const row = board.current?.children[active.floor];
    if (!frame.current || !row) return;
    const view = frame.current.getBoundingClientRect();
    const { top } = row.getBoundingClientRect();
    const { bottom } = (row.nextElementSibling ?? row).getBoundingClientRect();
    const calm = !seen.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    seen.current = true;
    const by = top < view.top + MARGIN_PX || bottom - top > view.height - 2 * MARGIN_PX ? top - view.top - MARGIN_PX : Math.max(0, bottom - view.bottom + MARGIN_PX);
    if (Math.abs(by) > 1) frame.current.scrollBy({ top: by, behavior: calm ? 'instant' : 'smooth' });
  }, [active.floor, turn]);

  const drive = (way: 'up' | 'down') => (
    <button type="button" className="dr-drive" data-way={way} data-off={!digging || undefined} aria-disabled={!ways?.[way]} onClick={() => onDrive(way)}>
      {way === 'up' ? <ArrowUp size={16} aria-label={ways?.freeUp ? 'Up' : undefined} /> : <ArrowDown size={16} />} {way === 'down' ? 'Down' : ways?.freeUp ? 'free' : 'Up'}
    </button>
  );

  const shaft = (level: number) => {
    const here = players.filter((p) => p.floor === level);
    const mine = me?.floor === level && !state.finished;
    const way = ways?.up && digger!.floor - 1 === level ? 'up' : ways?.down && digger!.floor + 1 === level ? 'down' : null;
    return (
      <div className="dr-shaft" data-many={here.length > 1 || undefined} data-way={way ?? undefined}>
        {way && <button type="button" className="dr-step" onClick={() => onDrive(way)} aria-label={`Drive ${way} to ${placeName(level)}`}>{way === 'up' ? <ArrowUp size={18} /> : <ArrowDown size={18} />}</button>}
        <b className="dr-place">{level === 0 ? 'Surface' : `Floor ${level}`}</b>
        {mine && level > 0 && drive('up')}
        <div className={`dr-diggers ${setup.waveClass('diggers', 'drop')}`}>
          {here.map((p) => (
            <div key={p.id} className="dr-digger" data-active={(p === active && !state.finished) || undefined} data-me={p === me || undefined} style={{ '--c': p.color } as React.CSSProperties}>
              <div data-glide={`digger-${p.id}`}>
                <DiggerImg mechId={p.mechId} robot={p.isCorpBot} />
                <b style={fit(nameOf(p))}>{nameOf(p)}</b>
              </div>
              {p.cargoIds && p.cargoIds.length > 0 && (
                <span className="dr-load" role="img" aria-label={`Carries ${pieces(p.cargo.length)}`}>
                  {p.cargoIds.map((id, i) => <i key={id} data-glide={`ore-${id}`}><OreImg mineral={p.cargo[i]} size={15} /></i>)}
                </span>
              )}
            </div>
          ))}
        </div>
        {mine && level < floors.length && drive('down')}
      </div>
    );
  };

  const ore = (floor: MineFloor) => floor.minerals.map((mineral, i) => {
    const can = Boolean(targets?.ore && digger!.floor === floor.level);
    const id = floor.oreIds?.[i];
    const price = getMineralSellPrice(seller, mineral);
    return (
      <button
        key={id ?? i} type="button" className="dr-ore" aria-disabled={!can} style={{ '--c': MINERAL_INFO[mineral].color } as React.CSSProperties}
        aria-label={`${can ? 'Take ' : ''}${MINERAL_INFO[mineral].name}, sells for ${amount(price, 'credit')}`}
        onClick={() => (can ? onTake(floor.level, i) : onHint(targetText(state, digger, seller, { kind: 'ore', floor: floor.level, mineral })))}
      >
        <span data-glide={id === undefined ? undefined : `ore-${id}`}><OreImg mineral={mineral} size={26} /></span>
        <em>{MINERAL_INFO[mineral].name}</em>
        <b>{price}<CreditImg size={14} /></b>
      </button>
    );
  });

  const tunnel = (tile: CorridorTile) => {
    if (tile.excavated) {
      const by = players.find((p) => p.progressTiles.some((t) => t.id === tile.id));
      return (
        <div key={tile.id} className="dr-tunnel" data-dug data-new={tile.id === newTile || undefined}>
          <b>{tile.name}</b>
          <small><Check size={15} aria-hidden="true" /> {by ? `Dug by ${by === me && nameOf(by) === 'You' ? 'you' : nameOf(by)}` : 'Dug'}</small>
        </div>
      );
    }
    const can = Boolean(targets?.tunnels.some((t) => t.id === tile.id));
    const [, ...gains] = tileGains({ ...tile, hasBattery: false });
    return (
      <button key={tile.id} type="button" className="dr-tunnel" aria-disabled={!can} onClick={() => (can ? onDig(tile) : onHint(targetText(state, digger, seller, { kind: 'tunnel', tile })))}>
        <b>{tile.name}</b>
        <span><Points n={tile.vp} />{tile.hasBattery && <Battery />}</span>
        <span><em className="dr-drills"><Pickaxe size={13} aria-hidden="true" /> {amount(tile.drillCost, 'Drill')}</em><i>{tile.spawnsMinerals.map((m, i) => <OreImg key={i} mineral={m} size={17} />)}</i></span>
        {gains.map((gain) => <em key={gain}>{/^\d+ (credit|fuel)/.test(gain) ? `+${gain}` : gain}</em>)}
      </button>
    );
  };

  const barrier = (floor: MineFloor, tile: BarrierTile) => {
    const can = targets?.barrier?.id === tile.id;
    const [, ...gains] = tileGains({ ...tile, hasBattery: false });
    return (
      <div className="dr-barrier" data-ready={can || undefined}>
        <Lock size={22} aria-hidden="true" />
        <div>
          <b>{floor.name}</b>
          <span><Points n={tile.vp} />{tile.hasBattery && <Battery />}{gains.map((gain) => <em key={gain}>+{gain}</em>)}</span>
          {tile.expandsAdvancedShop && <small>Then the advanced shop shows 5 cards.</small>}
        </div>
        <button type="button" aria-disabled={!can} onClick={() => (can ? onBreak(tile) : onHint(targetText(state, digger, seller, { kind: 'barrier', tile })))}>
          <Hammer size={17} aria-hidden="true" /> <span>{can ? 'Break through' : 'Closed'}<small>{amount(tile.drillCost, 'Drill')}{can ? '' : ` from Floor ${floor.level - 1}`}</small></span>
        </button>
      </div>
    );
  };

  return (
    <div className="dr-mine" ref={frame}>
      <div className="dr-board" ref={board} data-players={players.length}>
        <section className="dr-floor" data-level={0} data-here={me?.floor === 0 || undefined}>
          {shaft(0)}
          <button type="button" className={`dr-market ${setup.waveClass('diggers', 'slide')}`} onClick={onMarket} aria-label="What ore sells for: show all prices">
            <em>{seller === me ? 'What your ore sells for' : `What ${seller.name}’s ore sells for`}</em>
            {MINERAL_ORDER.map((m) => {
              const { name, marketSlots, overflowCredits } = MINERAL_INFO[m];
              const sold = seller.market[m] ?? 0;
              return (
                <span key={m} data-full={sold >= marketSlots.length || undefined}>
                  <OreImg mineral={m} size={28} />
                  <b>{getMineralSellPrice(seller, m)}<CreditImg size={15} /></b>
                  <small>{name}</small>
                  <i aria-hidden="true">{[...marketSlots, overflowCredits].map((price, i) => <u key={i} data-sold={i < sold || undefined} data-now={i === Math.min(sold, marketSlots.length) || undefined}>{price}</u>)}</i>
                </span>
              );
            })}
          </button>
        </section>
        {floors.map((floor) => (
          <section key={floor.level} className="dr-floor" data-level={floor.level} data-here={me?.floor === floor.level || undefined} data-closed={!floor.revealed || undefined}>
            {shaft(floor.level)}
            {floor.revealed || !floor.barrier ? (
              <div className={`dr-cave ${setup.waveClass('mine', 'slide')}`} style={setup.itemStyle('mine', floor.level, 120)}>
                <header>
                  <b>{floor.name}</b>
                  <div>{floor.minerals.length > 0 ? ore(floor) : <small>No ore. A tunnel brings new pieces.</small>}</div>
                </header>
                <div className="dr-tunnels">{floor.corridors.map(tunnel)}</div>
              </div>
            ) : floor === closed ? barrier(floor, floor.barrier) : (
              <div className="dr-deep"><Lock size={16} aria-hidden="true" /> {floor.name} <Points n={floor.barrier.vp} /></div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
