import React, { useEffect, useRef, useState } from 'react';
import { Check, Coffee, Info, RotateCcw, RotateCw, ShoppingBag } from 'lucide-react';
import { RollingCustomDie } from '../../../hub/RollingDie';
import {
  CASTLE_TOWER_ART, FACTION_FIG_ART, MADNESS_CHIP_ART, MADNESS_SHARD_ART, REGION_ART, SHARD_FACES, SHIELD_ART, STARTING_BATTLE_ART, TEA_CLOTH_BOARD_ART,
  WONDER_FIG_ART, WONDERLAND_MAP_CANVAS_ART,
} from '../assets';
import { count, FACTION_COLOR, FORGE_SPACES, REGION_NAME, REGION_SHORT, REGION_TEXT, wonderById } from '../data';
import { canVisitHead, hazardCost, moveDir, pastHead, unitsInRegion } from '../engine';
import { gainText, valueOf, who } from '../tell';
import type { Player, RegionId, WonderState } from '../types';
import type { HelpTarget } from '../WonderlandHelpCard';
import { ChipToken, Cup, Pawn } from '../WonderlandVisuals';
import { cellStyle, HIGH_RING, isWar, standStyle, warOrder, WIDE_RING } from '../viewHelpers';

const colorOf = (player: Player): React.CSSProperties => ({ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties);

// ---- The tea party ----

/** For each cup that a leader passes: slow enough to go with the eye. */
const WALK_MS = 350;

/** The next place on the way. -1 is the Head of the table, where everybody stops. */
function nextPlace(from: number, to: number, dir: 1 | -1, places: number): number {
  if (from === to) return from;
  if (from < 0) return dir === 1 ? 0 : places - 1;
  const next = from + dir;
  return next >= places ? -1 : next;
}

/** Leaders walk from cup to cup. A page that has just been opened shows where they are. */
export function useWalk(game: WonderState): { at: readonly number[]; walking: boolean } {
  const party = `${game.seed}-${game.round}`;
  const [shown, setShown] = useState({ party, at: game.players.map(({ pos }) => pos) });
  const fresh = shown.party === party ? shown.at : game.players.map(({ pos }) => pos);
  if (shown.party !== party) setShown({ party, at: fresh });
  const target = game.players.map(({ pos }) => pos).join();
  const walking = fresh.join() !== target;
  const due = useRef(0);
  useEffect(() => {
    if (!walking) {
      due.current = 0;
      return;
    }
    const step = (n: number) => setShown({
      party, at: game.players.map((player, i) => {
        let place = fresh[i];
        for (let k = 0; k < n && place !== player.pos; k += 1) place = nextPlace(place, player.pos, moveDir(player.faction), game.plates.length);
        return place;
      }),
    });
    // Nobody sees a page in the background, and its clock hardly runs.
    if (document.hidden) return step(game.plates.length + 1);
    due.current = (due.current || performance.now()) + WALK_MS;
    const timer = window.setTimeout(() => {
      // A slow device takes longer steps, so that it is not behind everybody else.
      const missed = Math.max(0, Math.floor((performance.now() - due.current) / WALK_MS));
      due.current += missed * WALK_MS;
      step(1 + missed);
    }, Math.max(0, due.current - performance.now()));
    return () => window.clearTimeout(timer);
  }, [walking, fresh.join(), target, party]);
  return { at: fresh, walking };
}

export interface ShardRoll { id: number; seat: number; n: number; inAir: boolean }

export const TeaTable: React.FC<{
  game: WonderState;
  you: number | null;
  /** This device chooses a cup now. */
  choosing: boolean;
  picked: number | 'head' | null;
  wide: boolean;
  shortWords?: boolean;
  at: readonly number[];
  roll: ShardRoll | null;
  className: string;
  onPick: (place: number | 'head') => void;
  onHelp: (target: HelpTarget) => void;
}> = ({ game, you, choosing, picked, wide, shortWords = false, at, roll, className, onPick, onHelp }) => {
  const ring = wide ? WIDE_RING : HIGH_RING;
  const active = game.players[game.active];
  const poisoning = game.pending?.kind === 'poison';
  // The cup stays where it is until the leader has come to it.
  const shownPlates = useRef(game.plates);
  const plates = game.plates.map((plate, i) => (
    !plate.card && game.players.some((player) => !player.ventured && player.pos === i && at[player.id] !== i) ? shownPlates.current[i] ?? plate : plate
  ));
  useEffect(() => { shownPlates.current = plates; });
  const atHead = game.players.filter((player) => !player.ventured && at[player.id] < 0);
  const toHead = choosing && canVisitHead(game);
  const roller = roll && who(game.players[roll.seat], you);
  return (
    <section className={`ww-tea ${wide ? 'is-wide' : ''} ${className}`} aria-label="The tea table" style={{ '--cols': ring.cols, '--rows': ring.rows } as React.CSSProperties}>
      <img className="ww-cloth" src={TEA_CLOTH_BOARD_ART} alt="" />
      <div className="ww-ring">
        <button type="button" className="ww-head" style={cellStyle(ring.head)} data-reach={toHead || undefined} aria-pressed={picked === 'head'} aria-label="Head of the table: new cups, and 1 to 3 shards" onClick={() => (toHead ? onPick('head') : onHelp({ kind: 'rules', part: 'tea' }))}>
          <span className="ww-sign"><img src={MADNESS_SHARD_ART} alt="" /><b>1–3</b></span>
          {wide ? 'Head of the table' : 'Head'}
        </button>
        {plates.map((plate, i) => (
          <Cup
            key={`${i}-${plate.card?.id ?? ''}`} plate={plate} round={game.round} wide={wide && !shortWords} style={cellStyle(ring.cups[i])} late={i}
            reach={!choosing || !plate.card || (poisoning && plate.poison) ? null : poisoning || !pastHead(game, active, i) ? 'now' : 'past'}
            poisoning={poisoning} chosen={picked === i} onTap={() => (choosing && !(poisoning && plate.poison) ? onPick(i) : onHelp({ kind: 'cup', plate: i }))}
          />
        ))}
        <div className="ww-tray" style={cellStyle(ring.tray)}>
          <Coffee aria-hidden="true" />
          <span>{game.tray.length ? `${game.tray.length} more` : 'no more cups'}</span>
        </div>
        <div className="ww-center">
          {roll && roller ? (
            <div className="ww-roll" role="status">
              <RollingCustomDie value={String(roll.n) as '1' | '2' | '3'} allFaces={['1', '2', '3']} faceImages={SHARD_FACES} rollKey={roll.id} durationMs={1000} size={wide ? 84 : 62} />
              <strong>{roll.inAir ? `${roller.name} ${roller.me ? 'roll' : 'rolls'} for shards` : `${count(roll.n, 'shard')}: minus ${count(roll.n, 'point')}`}</strong>
            </div>
          ) : (
            <>
              <p className="ww-way" style={colorOf(active)}>
                {moveDir(active.faction) === -1 ? <RotateCcw aria-hidden="true" /> : <RotateCw aria-hidden="true" />}
                <span>{active.id === you ? 'You walk' : `${active.name} walks`} this way</span>
              </p>
              <h2>Wonderlandians</h2>
              {wide && <small>A cup with a dark card brings you one of them.</small>}
              <div className="ww-offer">
                {game.market.map((raw) => {
                  const wonder = wonderById(raw.id) ?? raw;
                  return (
                    <button key={wonder.id} type="button" onClick={() => onHelp({ kind: 'wonder', id: wonder.id })} aria-label={`${wonder.name}, strength ${wonder.strength}. ${wonder.blurb}`}>
                      <img src={WONDER_FIG_ART[wonder.id]} alt="" />
                      <b>{wonder.strength}</b>
                      <span>{wonder.name}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
        {game.players.map((player) => {
          const first = atHead.indexOf(player);
          const shift = first < 0 ? 0 : (first - (atHead.length - 1) / 2) * Math.min(wide ? 0.24 : 0.36, 1.1 / atHead.length);
          return (
            <div key={player.id} className="ww-stand" data-active={(player.id === game.active && !isWar(game)) || undefined} data-head={at[player.id] < 0 || undefined} data-gone={player.ventured || undefined} style={{ ...standStyle(ring, at[player.id], shift), ...colorOf(player) }}>
              <img src={FACTION_FIG_ART[player.faction]} alt={player.ventured ? '' : player.name} title={player.name} data-glide-spot={`leader-${player.id}`} />
            </div>
          );
        })}
      </div>
    </section>
  );
};

// ---- The war ----

/** Everybody sees their own row first. The order around the table stays the same. */
const fromMe = (seats: readonly number[], me: number | null): number[] => {
  const at = me === null ? -1 : seats.indexOf(me);
  return at < 0 ? [...seats] : [...seats.slice(at), ...seats.slice(0, at)];
};

const Fighter: React.FC<{ game: WonderState; player: Player; you: number | null; told: boolean; onHelp: (target: HelpTarget) => void }> = ({ game, player, you, told, onHelp }) => {
  const battle = game.battle!;
  const { id, faction } = player;
  const out = battle.busted.includes(id);
  const stopped = battle.halted.includes(id);
  const over = battle.done;
  const strength = battle.strength[id] ?? 0;
  const units = unitsInRegion(player, battle.region);
  const { pending } = game;
  const asked = (pending?.kind === 'shield' || pending?.kind === 'soldier') && pending.seat === id ? pending.chip : null;
  const now = !over && (pending ? pending.seat === id : battle.opening ? battle.queue[0]?.seat === id : battle.pulse === id && game.phase === 'battle');
  const result = game.phase === 'report' || game.phase === 'forge' ? game.report?.rows.find((row) => row.seat === id) : undefined;
  const start = battle.start?.[id];
  /** Madness does not stay in the row: it goes to the sign that says what the next one costs. */
  const lastMadness = player.madnessTrack[player.madnessTrack.length - 1];
  const figures = player.wonders.filter(({ region }) => region === battle.region);
  const state = out ? 'out' : told && result ? 'done' : now ? 'now' : stopped ? 'stopped' : 'in';
  const text = told && result ? gainText(result)
    : out ? 'out of this battle'
    : `${now ? (battle.opening ? 'first chip' : id === you ? 'draw or stop' : 'choosing') : stopped ? 'stopped' : 'still in'}, ${count(units, 'unit')}`;
  return (
    <article className="ww-fighter" data-state={state} data-won={(told && game.report?.winner === id && Boolean(result)) || undefined} style={colorOf(player)}>
      <button type="button" className="ww-fighter-who" onClick={() => onHelp({ kind: 'player', seat: id })} aria-label={`${who(player, you).name}: ${text}`}>
        <img src={FACTION_FIG_ART[faction]} alt="" data-glide-spot={`leader-${id}`} />
        <span>
          <strong>{who(player, you).name}</strong>
          <small key={text}>{text}</small>
        </span>
      </button>
      {!out && !over && (() => {
        const hasMadness = player.bag.some((chip) => chip.kind === 'madness');
        const hasPoison = player.bag.some((chip) => chip.kind === 'poison');
        const cost = hazardCost(player, { kind: 'madness', madness: 1 });
        const title = hasMadness
          ? `The next Madness chip costs ${count(cost, 'unit')}`
          : hasPoison ? 'No Madness is left in the bag. Poison costs 1 unit.' : 'No Madness is left in the bag';
        return (
          <span className="ww-danger" data-none={!hasMadness || undefined} title={title} aria-label={title}>
            <img src={MADNESS_CHIP_ART[1]} alt="" data-glide={lastMadness && `chip-${lastMadness.id}`} data-glide-from={`bag-${id}`} />
            <b>{hasMadness ? `−${cost}` : '–'}</b>
          </span>
        );
      })()}
      {!out && !over && <img className="ww-shield" src={SHIELD_ART[player.shield]} alt={player.shield === 'ready' ? 'Shield ready' : 'Shield used'} title={player.shield === 'ready' ? 'The shield can block one Madness' : 'The shield is used in this battle'} />}
      <b className="ww-strength" key={strength} aria-label={`Strength ${strength}`}>{out ? '–' : strength}</b>
      <div className="ww-fighter-chips">
        {start && !out && (
          <>
            {start.leader > 0 && <span className="ww-part">Leader <b>{start.leader}</b></span>}
            {start.castle > 0 && <span className="ww-part">Castle <b>{start.castle}</b></span>}
            {start.wonders > 0 && <span className="ww-part">{figures.length === 1 ? wonderById(figures[0].id)?.name : 'Figures'} <b>{start.wonders}</b></span>}
          </>
        )}
        {player.active.map((chip) => <ChipToken key={chip.id} chip={chip} faction={faction} from={`bag-${id}`} onClick={() => onHelp({ kind: 'chip', chip, faction })} />)}
        {asked && <ChipToken key={asked.id} chip={asked} faction={faction} from={`bag-${id}`} className="is-asked" />}
        {out && lastMadness && <ChipToken chip={lastMadness} faction={faction} from={`bag-${id}`} onClick={() => onHelp({ kind: 'chip', chip: lastMadness, faction })} />}
        <span className="ww-bag-sign" title={`${count(player.bag.length, 'chip')} in the bag`} data-glide-spot={`bag-${id}`}><ShoppingBag aria-hidden="true" />{player.bag.length}</span>
      </div>
    </article>
  );
};

export const WarTable: React.FC<{
  game: WonderState;
  me: number | null;
  you: number | null;
  /** The result may be seen here. */
  told: boolean;
  onHelp: (target: HelpTarget) => void;
}> = ({ game, me, you, told, onHelp }) => {
  const { battle } = game;
  if (!battle) return null;
  const value = valueOf(game);
  const alone = battle.participants.length === 1;
  return (
    <section className="ww-war" aria-label={`The battle for ${REGION_TEXT[battle.region]}`}>
      <img className="ww-war-art" src={REGION_ART[battle.region]} alt="" />
      <header>
        <h2>{REGION_NAME[battle.region]}</h2>
        <p><b>{count(value, 'point')}</b> {alone ? 'or a castle' : `and a castle for the strongest, ${Math.ceil(value / 2)} for second place`}</p>
      </header>
      <div className="ww-track" aria-label="Strength">
        {Array.from({ length: 26 }, (_, strength) => (
          <span key={strength} data-gold={FORGE_SPACES.includes(strength) || undefined}>
            <i>{strength}</i>
            {battle.participants.filter((seat) => !battle.busted.includes(seat) && (battle.strength[seat] ?? 0) === strength).map((seat, i) => (
              <img key={seat} src={FACTION_FIG_ART[game.players[seat].faction]} alt={`${game.players[seat].name}: ${strength}`} data-glide={`track-${seat}`} data-glide-from={`leader-${seat}`} style={{ ...colorOf(game.players[seat]), '--i': i } as React.CSSProperties} />
            ))}
          </span>
        ))}
      </div>
      <div className="ww-fighters" style={{ '--n': battle.participants.length } as React.CSSProperties}>
        {fromMe(battle.participants, me).map((seat) => <Fighter key={seat} game={game} player={game.players[seat]} you={you} told={told} onHelp={onHelp} />)}
      </div>
    </section>
  );
};

// ---- The map, under both ----

export const RegionMap: React.FC<{
  game: WonderState;
  you: number | null;
  /** This device chooses a region now: what happens there, "Place 2 supporters in". */
  choose: string | null;
  className: string;
  onChoose: (region: RegionId) => void;
  onHelp: (target: HelpTarget) => void;
}> = ({ game, you, choose, className, onChoose, onHelp }) => {
  const order = warOrder(game);
  const war = isWar(game);
  const { battle, pending } = game;
  return (
    <section className={`ww-map ${className}`} aria-label="The regions" style={{ backgroundImage: `url(${WONDERLAND_MAP_CANVAS_ART})` }}>
      {order.map((region, i) => {
        const now = battle?.region === region;
        const done = war && !now && !game.regionQueue.includes(region);
        const builder = pending?.kind === 'castle' ? game.players[pending.seat] : null;
        const open = choose !== null && !builder?.castles.includes(region);
        const value = game.tiles[region]?.[game.round - 1] ?? 0;
        return (
          <div key={region} className="ww-land" data-now={now || undefined} data-done={done || undefined} data-open={open || undefined}>
            <button
              type="button" className="ww-land-tap" onClick={() => (open ? onChoose(region) : onHelp({ kind: 'region', region }))}
              aria-label={open ? `${choose} ${REGION_TEXT[region]}` : `${REGION_NAME[region]}, ${count(value, 'point')}`}
            >
              <span className="ww-land-art"><img src={REGION_ART[region]} alt="" /></span>
              <span className="ww-land-head">
                <span className="ww-land-nth">{done ? <Check aria-label="fought" /> : now ? 'now' : `${i + 1}.`}</span>
                <b title={`${count(value, 'point')} in this round`}>{value}</b>
              </span>
              <strong>{REGION_SHORT[region]}</strong>
              <span className="ww-land-units">
                {game.players.map((player) => {
                  const supporters = player.supporters[region];
                  const figures = player.wonders.filter((figure) => figure.region === region);
                  const leader = player.leaderRegion === region;
                  const castle = player.castles.includes(region);
                  if (!supporters && !figures.length && !leader && !castle) return null;
                  const home = `leader-${player.id}`;
                  return (
                    <span key={player.id} className="ww-army" data-you={player.id === you || undefined} style={colorOf(player)} title={`${who(player, you).name}: ${count(unitsInRegion(player, region), 'unit')}${castle ? ' and a castle' : ''}`}>
                      {supporters > 0 && (
                        <span className="ww-supporters">
                          <span>{Array.from({ length: supporters }, (_, n) => <Pawn key={n} glide={`sup-${player.id}-${region}-${n}`} from={home} />)}</span>
                          {supporters}
                        </span>
                      )}
                      {leader && <img src={FACTION_FIG_ART[player.faction]} alt="leader" data-glide={home} data-glide-from={home} />}
                      {figures.map(({ id }) => <img key={id} src={WONDER_FIG_ART[id]} alt={wonderById(id)?.name} data-glide={`wonder-${id}`} data-glide-from={home} />)}
                      {castle && <img src={CASTLE_TOWER_ART} alt="castle" className="is-castle" data-glide={`castle-${player.id}-${region}`} data-glide-from={home} />}
                    </span>
                  );
                })}
              </span>
            </button>
            {i === 0 && !war && <img className="ww-land-first" src={STARTING_BATTLE_ART} alt="" title="The first battle is here" />}
            {open && <button type="button" className="ww-land-info" onClick={() => onHelp({ kind: 'region', region })} aria-label={`About ${REGION_TEXT[region]}`}><Info size={17} /></button>}
          </div>
        );
      })}
    </section>
  );
};
