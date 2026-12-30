import React from 'react';
import { ArrowDown, Check, Cog, Fuel, Layers, Package, Pickaxe, Trash2 } from 'lucide-react';
import { CGE_RULES, getDrillerCardDef, MECH_BY_ID, MILESTONE_BY_ID } from './data';
import { Battery, CreditImg, DiggerImg, DrillerCard, DroneImg, OreImg } from './DrillerArt';
import {
  activateMechTorso, amount, convertFuelToDrill, convertFuelToMove, discardHandCardForCredits, getAvailableBatteryTiles, getCargoCap, getFuelCap, getProgressUsage, getTopDeckCard,
  playCardForEffect, playCardForFuel, takeEmergencyDamage, toggleHoldCard,
} from './engine';
import { canBeBurned, priceText } from './tell';
import type { DrillerCardInstance, DrillerPlayer, DrillersState } from './types';

/** Something that opens over the table. */
export type SheetKind =
  | { kind: 'card'; defId: string; uid?: string; from?: 'hand' | 'basic' | 'advanced' }
  | { kind: 'battery'; uid: string }
  | { kind: 'ore'; uid: string }
  | { kind: 'digger'; playerId: string }
  | { kind: 'cards' | 'remove' | 'storage' | 'market' | 'refresh' | 'overdrive' };

export interface Commands {
  /** `key` names the button: a second tap on it that comes at once does nothing. */
  act: (key: string, update: (now: DrillersState) => DrillersState) => void;
  /** Says why something cannot be done now. */
  hint: (text: string) => void;
  open: (sheet: SheetKind | null) => void;
  /** Overdrive costs points, and this device has not been told yet. */
  askOverdrive: boolean;
}

interface DockProps {
  state: DrillersState;
  me: DrillerPlayer;
  commands: Commands;
}

const Count: React.FC<{ kind: string; label: string; value: React.ReactNode; icon: React.ReactNode }> = ({ kind, label, value, icon }) => (
  <span className="dr-count" data-kind={kind}>{icon}<b key={String(value)}>{value}</b><small>{label}</small></span>
);

/** What a digger has right now. The own storage opens with a tap, because ore can be sold from there. */
export const Counts: React.FC<{ state: DrillersState; player: DrillerPlayer; active: boolean; onStorage?: () => void }> = ({ state, player, active, onStorage }) => {
  const { moves, drills } = active ? state.pool : { moves: 0, drills: 0 };
  const cap = getCargoCap(player);
  const ore = `${player.cargo.length}/${cap}`;
  const box = <Package size={17} aria-hidden="true" />;
  return (
    <div className="dr-counts">
      <Count kind="fuel" label="fuel" value={`${player.fuel}/${getFuelCap(player)}`} icon={<Fuel size={17} aria-hidden="true" />} />
      <Count kind="credits" label={player.credits === 1 ? 'credit' : 'credits'} value={player.credits} icon={<CreditImg size={18} />} />
      <Count kind="moves" label={moves === 1 ? 'Move' : 'Moves'} value={moves} icon={<ArrowDown size={17} aria-hidden="true" />} />
      <Count kind="drills" label={drills === 1 ? 'Drill' : 'Drills'} value={drills} icon={<Pickaxe size={17} aria-hidden="true" />} />
      {onStorage ? (
        <button type="button" className="dr-count" data-kind="ore" data-full={player.cargo.length >= cap || undefined} onClick={onStorage} aria-label={`Storage: ${player.cargo.length} of ${cap} ore. Show it`}>
          {box}<b key={ore}>{ore}</b><small>ore</small>
        </button>
      ) : <Count kind="ore" label="ore" value={ore} icon={box} />}
    </div>
  );
};

/** What fuel buys, what only this digger can do, and Overdrive. */
export const Actions: React.FC<DockProps & { digging: boolean }> = ({ state, me, digging, commands: { act, hint, open, askOverdrive } }) => {
  const { name, ability } = MECH_BY_ID[me.mechId];
  const { defaultMoveFuelCost: move, defaultDrillFuelCost: drill, overdriveFuelGain } = CGE_RULES;
  const usedUp = { ability: digging && me.torsoUsedThisTurn, overdrive: digging && me.overdriveUsedThisTurn };
  const buttons = [
    { key: 'move', gain: '+1 Move', price: `${move} fuel`, update: convertFuelToMove, why: `A Move costs ${move} fuel. You have ${me.fuel}.` },
    { key: 'drill', gain: '+1 Drill', price: `${drill} fuel`, update: convertFuelToDrill, why: `A Drill costs ${drill} fuel. You have ${me.fuel}.` },
    {
      key: 'ability', title: name, gain: ability.gain, price: usedUp.ability ? 'used' : ability.price, update: activateMechTorso,
      why: usedUp.ability ? `${name} can do this once a turn.` : ability.text,
    },
    {
      key: 'overdrive', title: 'Overdrive', gain: `+${Math.min(overdriveFuelGain, Math.max(0, getFuelCap(me) - me.fuel)) || overdriveFuelGain} fuel`, price: usedUp.overdrive ? 'used' : state.damageSupply > 0 ? '−2 points' : 'costs ore', update: takeEmergencyDamage,
      why: usedUp.overdrive ? 'Overdrive works once a turn.' : 'Your tank is full.',
    },
  ];
  return (
    <div className="dr-actions">
      {buttons.map(({ key, title, gain, price, update, why }) => {
        const can = digging && update(state) !== state;
        return (
          <button
            key={key} type="button" data-kind={key} aria-disabled={!can}
            onClick={() => (!can ? hint(digging ? why : 'You can do this while you are digging.') : key === 'overdrive' && askOverdrive ? open({ kind: 'overdrive' }) : act(key, update))}
          >
            {title && <i>{title}</i>}
            <b>{gain}</b>
            <small>{price}</small>
          </button>
        );
      })}
    </div>
  );
};

/** What can be done with a card in the hand right now: burn or play it, put it away, or keep it. */
export const HandButtons: React.FC<DockProps & { card: DrillerCardInstance }> = ({ state, me, card: { uid, defId }, commands: { act, hint, open } }) => {
  const def = getDrillerCardDef(defId);
  if (state.phase === 'upkeep') {
    const kept = state.holdUids.includes(uid);
    const can = toggleHoldCard(state, uid) !== state;
    return (
      <button type="button" className="dr-keep" aria-pressed={kept} aria-disabled={!can} onClick={() => (can ? act(`keep ${uid} ${kept}`, (now) => toggleHoldCard(now, uid)) : hint('Each card more costs 1 fuel, and your tank is empty.'))}>
        {kept ? <><Check size={17} aria-hidden="true" /> Kept</> : 'Keep'}
      </button>
    );
  }
  if (state.phase === 'surfacing') {
    return <button type="button" className="dr-away" onClick={() => act(`away ${uid}`, (now) => discardHandCardForCredits(now, uid))}>Put away<small>+{amount(CGE_RULES.surfaceDiscardCardCredits, 'credit')}</small></button>;
  }

  const room = getFuelCap(me) - me.fuel;
  const { fuelGain = 0, overflowMineralCost, ...more } = def.effect;
  const burns = Math.min(room, def.burnFuel);
  /** A card that only brings fuel is of no use with a full tank. */
  const useless = fuelGain > 0 && room === 0 && Object.keys(more).length === 0;
  const price = priceText(def);
  const why = useless ? 'Your tank is full.'
    : overflowMineralCost ? (me.cargo.length === 0 ? `${def.name} needs one piece of ore from your storage.` : null)
    : me.fuel < def.fuelCost ? `Playing it costs ${def.fuelCost} fuel. You have ${me.fuel}.` : null;
  const play = () => {
    if (why) hint(why);
    else if (overflowMineralCost) open({ kind: 'ore', uid });
    else act(`play ${uid}`, (now) => playCardForEffect(now, uid));
  };
  return (
    <>
      {canBeBurned(def) && (
        <button type="button" className="dr-burn" aria-disabled={burns === 0} onClick={() => (burns === 0 ? hint('Your tank is full. Play the card, or use fuel first.') : act(`burn ${uid}`, (now) => playCardForFuel(now, uid)))}>
          {burns === 0 ? <>Tank<small>full</small></> : <>Burn<small>+{burns} fuel</small></>}
        </button>
      )}
      <button type="button" className="dr-play" aria-disabled={why !== null} onClick={play}>
        {useless ? <>Tank<small>full</small></> : <>Play<small>{price ? `−${price}` : fuelGain ? `+${Math.min(room, fuelGain)} fuel` : 'free'}</small></>}
      </button>
    </>
  );
};

/** The cards in the hand. Whoever waits for their turn sees in full what they could do. */
export const Hand: React.FC<DockProps & { mine: boolean; className?: string; /** What lies behind the cards. */ children?: React.ReactNode }> = ({ state, me, mine, commands, className = '', children }) => (
  <ul className={`dr-hand ${className}`} aria-label="Your cards" style={{ '--n': me.hand.length } as React.CSSProperties}>
    {me.hand.map((card) => (
      <li key={card.uid}>
        <DrillerCard
          def={getDrillerCardDef(card.defId)} full={!mine || state.phase !== 'operations'} marked={mine && state.phase === 'upkeep' && state.holdUids.includes(card.uid)}
          onRead={(def) => commands.open({ kind: 'card', defId: def.id, uid: card.uid, from: 'hand' })}
        >
          {mine && <HandButtons state={state} me={me} card={card} commands={commands} />}
        </DrillerCard>
      </li>
    ))}
    {me.hand.length === 0 && <li className="dr-empty">No cards left. You draw 3 at the end of your turn.</li>}
    {children && <li className="dr-behind">{children}</li>}
  </ul>
);

interface NextProps { me: DrillerPlayer; commands: Commands }

/** How many cards this player has used since the deck was shuffled. */
const usedCards = (me: DrillerPlayer): number => me.discard.length + me.played.length;

/** The card on top of the deck is open, so that everybody can plan. On a phone there is only room for its name. */
export const NextChips: React.FC<NextProps> = ({ me, commands: { open } }) => {
  const next = getTopDeckCard(me);
  return (
    <>
      <button type="button" className="dr-chip" disabled={!next} onClick={() => next && open({ kind: 'card', defId: next.defId })}>Next: <b>{next ? getDrillerCardDef(next.defId).name : 'your used cards'}</b></button>
      <button type="button" className="dr-chip" onClick={() => open({ kind: 'cards' })}><Layers size={16} aria-hidden="true" /> Used <b>{usedCards(me)}</b></button>
    </>
  );
};

export const NextCard: React.FC<NextProps> = ({ me, commands: { open } }) => {
  const next = getTopDeckCard(me);
  return (
    <aside className="dr-next-card">
      <h3>Next card</h3>
      {next ? <DrillerCard def={getDrillerCardDef(next.defId)} full onRead={() => open({ kind: 'card', defId: next.defId })} /> : <p>Your deck is empty. Your used cards are shuffled into a new one.</p>}
      <button type="button" className="dr-chip" onClick={() => open({ kind: 'cards' })}><Layers size={16} aria-hidden="true" /> Deck <b>{me.deck.length}</b> · Used <b>{usedCards(me)}</b></button>
    </aside>
  );
};

/** Cards may leave the deck for good: only when something has brought this chance. */
export const RemoveChip: React.FC<{ state: DrillersState; commands: Commands }> = ({ state: { pool }, commands: { open } }) =>
  pool.repairs > 0 && <button type="button" className="dr-chip is-gift" onClick={() => open({ kind: 'remove' })}><Trash2 size={16} aria-hidden="true" /> Remove a card{pool.repairs > 1 && <b> {pool.repairs}</b>}</button>;

/** The machines that work all the time. */
export const Machines: React.FC<NextProps> = ({ me, commands: { open } }) => me.permanents.map(({ uid, defId }) => (
  <button key={uid} type="button" className="dr-chip is-machine" onClick={() => open({ kind: 'card', defId })}><Cog size={16} aria-hidden="true" /> {getDrillerCardDef(defId).name}</button>
));

/** The places on a player's track: everything they dug, and ore for which the market had no room. */
export const Track: React.FC<{ state: DrillersState; player: DrillerPlayer }> = ({ state, player }) => {
  const { progressTiles, overflow } = player;
  const { progressTrackLength } = state.settings;
  const used = getProgressUsage(player);
  return (
    <ol className="dr-track" aria-label={`Track: ${used} of ${progressTrackLength} places`}>
      {Array.from({ length: Math.max(progressTrackLength, used) }, (_, i) => {
        const tile = progressTiles[i];
        const ore = overflow[i - progressTiles.length];
        const goal = state.milestones.find((m) => MILESTONE_BY_ID[m.id].progressThreshold === i + 1);
        const points = tile && Math.max(0, tile.vp - (tile.exhausted ? CGE_RULES.batteryExhaustVpPenalty : 0));
        return (
          <li key={i} data-full={i < used || undefined}>
            {tile ? <b title={`${tile.name}: ${amount(points, 'point')}`}>{points}{tile.hasBattery && !tile.exhausted && <Battery />}</b>
              : ore ? <OreImg mineral={ore} size={22} />
              : <span>{i + 1}</span>}
            {goal && <small data-claimed={goal.claimedByPlayerId === null ? undefined : goal.claimedByPlayerId === player.id ? 'me' : 'other'}>+{MILESTONE_BY_ID[goal.id].vp}</small>}
          </li>
        );
      })}
    </ol>
  );
};

/** The digger on a larger screen: its fuel, its counts, the track, the storage. */
export const Console: React.FC<DockProps & { digging: boolean; active: boolean; title: string }> = ({ state, me, commands, digging, active, title }) => {
  const { name } = MECH_BY_ID[me.mechId];
  const cap = getFuelCap(me);
  const batteries = getAvailableBatteryTiles(me).length;
  return (
    <section className="dr-console" aria-label={title} style={{ '--c': me.color } as React.CSSProperties}>
      <header>
        <button type="button" onClick={() => commands.open({ kind: 'digger', playerId: me.id })} aria-label={`${title}: show everything`}><DiggerImg mechId={me.mechId} robot={me.isCorpBot} size={46} /></button>
        <div>
          <strong>{title}</strong> <small>{name}</small>
          <div className="dr-tank" role="img" aria-label={`Tank: ${me.fuel} of ${cap} fuel`}>{Array.from({ length: cap }, (_, i) => <i key={i} data-on={i < me.fuel || undefined} />)}</div>
        </div>
        <div className="dr-drones" role="img" aria-label={`${me.dronesReady} of ${me.dronesMax} drones ready`} title="Drones: each one sells ore from the mine, or buys a card there">
          {Array.from({ length: me.dronesMax }, (_, i) => <DroneImg key={i} ready={i < me.dronesReady} size={24} />)}
        </div>
      </header>
      <Counts state={state} player={me} active={active} onStorage={() => commands.open({ kind: 'storage' })} />
      <Actions state={state} me={me} digging={digging} commands={commands} />
      <div className="dr-console-track">
        <small>Track <b>{getProgressUsage(me)}</b> of {state.settings.progressTrackLength}{batteries > 0 && <> · {batteries} {batteries === 1 ? 'battery' : 'batteries'}</>}</small>
        <Track state={state} player={me} />
      </div>
    </section>
  );
};
