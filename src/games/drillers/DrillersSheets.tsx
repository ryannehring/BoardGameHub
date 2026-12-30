import React, { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { DRILLERS_ASSETS } from './assets';
import { CGE_RULES, getDrillerCardDef, MECH_BY_ID, MINERAL_INFO, MINERAL_ORDER } from './data';
import { DiggerImg, DrillerCard, DroneImg, OreImg, Points } from './DrillerArt';
import { Counts, HandButtons, Track, type Commands, type SheetKind } from './DrillersDock';
import { BuyButton } from './DrillersRail';
import {
  amount, buyShopCard, getActivePlayer, getAvailableBatteryTiles, getCargoCap, getFuelCap, getProgressUsage, getSalePrices, getTopDeckCard, playCardForEffect, repairCard, sellMineral, takeEmergencyDamage,
  useShopRefreshTile, type RepairZone,
} from './engine';
import { canBeBurned, digQuestion, kindText, playText, priceText, sellQuestion, type Question } from './tell';
import type { DrillerCardInstance, DrillerPlayer, DrillersState } from './types';

/** Everything that opens over the table looks like this. */
export const Sheet: React.FC<{ title: string; onClose: () => void; wide?: boolean; children: React.ReactNode; footer?: React.ReactNode }> = ({ title, onClose, wide = false, children, footer }) => (
  <div className="tc-theme" data-theme="industrial">
    <TableDialog label={title} onDismiss={onClose} maxWidth={wide ? 700 : 540} className="bgh-dialog tc-dialog dr-sheet">
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      {children}
      {footer && <footer>{footer}</footer>}
    </TableDialog>
  </div>
);

interface SheetsProps {
  sheet: SheetKind;
  state: DrillersState;
  /** The player at this device, or null. */
  me: DrillerPlayer | null;
  /** It is their turn, on this device. */
  mine: boolean;
  nameOf: (player: DrillerPlayer) => string;
  commands: Commands;
  /** Does it at once, or after a question. */
  ask: (question: Question | null, yes: () => void) => void;
  onClose: () => void;
}

export const DrillersSheets: React.FC<SheetsProps> = ({ sheet, state, me, mine, nameOf, commands, ask, onClose }) => {
  /** Whatever is done from here closes it first. */
  const closing: Commands = { ...commands, act: (key, update) => { onClose(); commands.act(key, update); } };
  const props = { state, commands: closing, ask, onClose, nameOf };
  switch (sheet.kind) {
    case 'card': return <CardSheet {...props} sheet={sheet} me={mine ? me : null} />;
    case 'cards': return me && <CardsSheet me={me} onClose={onClose} />;
    case 'storage': return <StorageSheet {...props} player={me ?? getActivePlayer(state)} mine={mine} />;
    case 'market': return <MarketSheet player={me ?? getActivePlayer(state)} onClose={onClose} title={me ? 'What your ore sells for' : `What ${getActivePlayer(state).name}’s ore sells for`} />;
    case 'digger': return <DiggerSheet {...props} player={state.players.find((p) => p.id === sheet.playerId)!} />;
    default:
      if (!mine || !me) return null;
      return sheet.kind === 'battery' ? <BatterySheet {...props} me={me} uid={sheet.uid} />
        : sheet.kind === 'ore' ? <OreSheet {...props} me={me} uid={sheet.uid} />
        : sheet.kind === 'remove' ? <RemoveSheet {...props} me={me} />
        : sheet.kind === 'refresh' ? (
          <Sheet title="New cards in a shop" onClose={onClose}>
            <p>All cards of one shop go away, and new ones come. You can do this once a game. If you never do, you get 1 point at the end.</p>
            <div className="dr-choices">
              {(['basic', 'advanced'] as const).map((tier) => <button key={tier} type="button" onClick={() => closing.act('refresh', (now) => useShopRefreshTile(now, tier))}>{tier === 'basic' ? 'Basic shop' : 'Advanced shop'}</button>)}
            </div>
          </Sheet>
        ) : <OverdriveSheet me={me} onClose={onClose} onYes={() => closing.act('overdrive', takeEmergencyDamage)} />;
  }
};

const OverdriveSheet: React.FC<{ me: DrillerPlayer; onClose: () => void; onYes: () => void }> = ({ me, onClose, onYes }) => {
  const cap = getFuelCap(me);
  const gain = Math.min(CGE_RULES.overdriveFuelGain, Math.max(0, cap - me.fuel));
  return (
    <Sheet
      title="Use Overdrive?" onClose={onClose}
      footer={<><button type="button" onClick={onClose}>Go back</button><button type="button" className="is-go" onClick={onYes}>Yes, +{gain} fuel</button></>}
    >
      <p>You get {gain} fuel at once{gain < CGE_RULES.overdriveFuelGain ? ` (your tank holds at most ${cap})` : ''}. But a Damage card goes into your deck. It costs you 2 points at the end, unless you remove it before.</p>
    </Sheet>
  );
};

type Shared = Pick<SheetsProps, 'state' | 'commands' | 'ask' | 'onClose' | 'nameOf'>;

const CardSheet: React.FC<Shared & { sheet: Extract<SheetKind, { kind: 'card' }>; me: DrillerPlayer | null }> = ({ state, commands, sheet: { defId, uid, from }, me, onClose }) => {
  const def = getDrillerCardDef(defId);
  const price = priceText(def);
  const card = from === 'hand' ? me?.hand.find((c) => c.uid === uid) : from ? state[from === 'basic' ? 'basicShop' : 'advancedShop'].find((c) => c.uid === uid) : undefined;
  const buys = me && (state.phase === 'surfacing' || state.phase === 'operations');
  return (
    <Sheet title={def.name} onClose={onClose}>
      <div className="dr-card-sheet">
        <img src={DRILLERS_ASSETS.cards[def.id]} alt="" />
        <p>{kindText(def)}</p>
        <ul>
          {canBeBurned(def) && <li><b>Burn it:</b> {amount(def.burnFuel, 'fuel')} for your tank.</li>}
          <li>{def.kind !== 'permanent' && <b>Play it{price && ` for ${price}`}: </b>}{playText(def)}</li>
          {def.vp !== 0 && <li><b>At the end:</b> {def.vp > 0 ? `it is worth ${amount(def.vp, 'point')}.` : `it costs you ${amount(-def.vp, 'point')}, unless you remove it.`}</li>}
        </ul>
        {card && me && (from === 'hand'
          ? <div className="dr-sheet-buttons"><HandButtons state={state} me={me} card={card} commands={commands} /></div>
          : from && buys && <div className="dr-sheet-buttons"><BuyButton state={state} me={me} card={card} tier={from} commands={commands} /></div>)}
      </div>
    </Sheet>
  );
};

/** "2 × Grabber": the same cards together. */
const CardList: React.FC<{ cards: readonly DrillerCardInstance[] }> = ({ cards }) => {
  const ids = [...new Set(cards.map((c) => c.defId))];
  return (
    <ul className="dr-list">
      {ids.map((id) => {
        const def = getDrillerCardDef(id);
        const n = cards.filter((c) => c.defId === id).length;
        return <li key={id}><img src={DRILLERS_ASSETS.cards[id]} alt="" /><span><b>{n > 1 && `${n} × `}{def.name}</b><small>{playText(def)}</small></span>{def.vp !== 0 && <Points n={def.vp} />}</li>;
      })}
    </ul>
  );
};

const CardsSheet: React.FC<{ me: DrillerPlayer; onClose: () => void }> = ({ me, onClose }) => {
  const used = [...me.played, ...me.discard];
  // The order of the deck is a secret, except for the card on top.
  const deck = [...me.deck].sort((a, b) => a.defId.localeCompare(b.defId));
  return (
    <Sheet title="Your cards" onClose={onClose}>
      <p>You draw from your deck. When it is empty, your used cards are shuffled into a new one.</p>
      <h3>In your deck: {deck.length}</h3>
      <CardList cards={deck} />
      <h3>Used: {used.length}</h3>
      <CardList cards={used} />
    </Sheet>
  );
};

const StorageSheet: React.FC<Shared & { player: DrillerPlayer; mine: boolean }> = ({ state, player, mine, commands: { act }, ask, onClose, nameOf }) => {
  const { cargo, cargoIds, dronesReady, dronesMax } = player;
  const fromHere = mine && state.phase === 'operations' && (dronesReady > 0 || state.pool.remoteSells > 0);
  const prices = getSalePrices(player, cargo);
  const send = (i: number) => ask(sellQuestion(state, player, [cargo[i]]), () => act(`send ${cargoIds?.[i] ?? i}`, (now) => {
    const ids = getActivePlayer(now).cargoIds;
    return sellMineral(now, cargoIds?.[i] !== undefined && ids ? ids.indexOf(cargoIds[i]) : i, false, true);
  }));
  return (
    <Sheet title={nameOf(player) === 'You' ? 'Your storage' : `The storage of ${player.name}`} onClose={onClose}>
      <p>{cargo.length} of {getCargoCap(player)} places {cargo.length === 1 ? 'is' : 'are'} full. {cargo.length === 0 ? 'Ore from the mine goes in here.' : 'On the Surface, you sell everything at once.'}</p>
      <ul className="dr-list">
        {cargo.map((m, i) => (
          <li key={cargoIds?.[i] ?? i}>
            <OreImg mineral={m} size={34} />
            <span><b>{MINERAL_INFO[m].name}</b><small>sells for {amount(prices[i], 'credit')}</small></span>
            {fromHere && <button type="button" onClick={() => send(i)}>{state.pool.remoteSells > 0 ? 'Sell it now' : 'Send a drone'}<small>+{amount(getSalePrices(player, [m])[0], 'credit')}</small></button>}
          </li>
        ))}
      </ul>
      <div className="dr-drone-note">
        <span>{Array.from({ length: dronesMax }, (_, i) => <DroneImg key={i} ready={i < dronesReady} size={28} />)}</span>
        <p>{dronesReady} of {dronesMax} drones are ready. From the mine, a drone sells one piece of ore, or brings one card from the shop. All drones come back when you stop on the Surface.</p>
      </div>
    </Sheet>
  );
};

const MarketSheet: React.FC<{ player: DrillerPlayer; title: string; onClose: () => void }> = ({ player, title, onClose }) => (
  <Sheet title={title} onClose={onClose}>
    <p>The more you sell of one kind, the more the next piece brings. When its row is full, more pieces bring little, and each one takes a place on your track.</p>
    <table className="dr-prices">
      <thead><tr><th>Ore</th><th>Credits for each piece</th><th>Then</th><th>At the end</th></tr></thead>
      <tbody>
        {MINERAL_ORDER.map((m) => {
          const { name, marketSlots, overflowCredits, vp } = MINERAL_INFO[m];
          const sold = player.market[m] ?? 0;
          const more = getSalePrices(player, [m])[0] - (marketSlots[sold] ?? overflowCredits);
          return (
            <tr key={m}>
              <th scope="row"><OreImg mineral={m} size={26} /> {name}</th>
              <td>{marketSlots.map((price, i) => <u key={i} data-sold={i < sold || undefined} data-now={i === sold || undefined}>{price + more}</u>)}</td>
              <td><u data-now={sold >= marketSlots.length || undefined}>{overflowCredits + more}</u></td>
              <td><Points n={vp} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
    <p>Every piece you dig brings its points at the end, whether you have sold it or not.</p>
  </Sheet>
);

/** Everything about one digger. On a phone it is a page of its own, right above the counts of whoever holds the phone. */
export const DiggerPanel: React.FC<{ state: DrillersState; player: DrillerPlayer; own?: boolean; children?: React.ReactNode }> = ({ state, player, own = false, children }) => {
  const { name, ability } = MECH_BY_ID[player.mechId];
  const places = state.settings.progressTrackLength;
  const text = own ? ability.text : ability.text.replace(/\byou get\b/g, 'this digger gets');
  return (
    <div className="dr-digger-panel" style={{ '--c': player.color } as React.CSSProperties}>
      <header>
        <DiggerImg mechId={player.mechId} robot={player.isCorpBot} size={72} />
        {player.isCorpBot
          ? <p><b>{player.name}</b> is a robot digger with rules of its own. It needs no fuel and buys nothing. It wins ties.</p>
          : <p><b>{name}</b> {text}</p>}
      </header>
      {children}
      <h3>The track: {getProgressUsage(player)} of {places} places</h3>
      <Track state={state} player={player} />
      <p>Every tunnel and barrier takes a place, and so does ore for which the market has no room. The first one to fill 3, 5, 7 or 9 places gets extra points. When a track is full, the last round starts.</p>
      {player.permanents.length > 0 && <><h3>Machines</h3><CardList cards={player.permanents} /></>}
    </div>
  );
};

const DiggerSheet: React.FC<Shared & { player: DrillerPlayer }> = ({ state, player, nameOf, commands: { open }, onClose }) => {
  const own = nameOf(player) === 'You';
  return (
    <Sheet title={own ? 'Your digger' : `The digger of ${player.name}`} onClose={onClose}>
      <DiggerPanel state={state} player={player} own={own}>
        {!player.isCorpBot && <Counts state={state} player={player} active={player === getActivePlayer(state)} onStorage={own ? () => open({ kind: 'storage' }) : undefined} />}
      </DiggerPanel>
    </Sheet>
  );
};

const BatterySheet: React.FC<Shared & { me: DrillerPlayer; uid: string }> = ({ state, me, uid, commands: { act }, onClose }) => {
  const card = state.advancedShop.find((c) => c.uid === uid);
  if (!card) return null;
  const def = getDrillerCardDef(card.defId);
  return (
    <Sheet title={`Which battery for ${def.name}?`} onClose={onClose}>
      <p>An advanced card uses up a battery. The tunnel or barrier it came with is worth 2 points less then.</p>
      <div className="dr-choices">
        {getAvailableBatteryTiles(me).map((tile) => (
          <button key={tile.id} type="button" onClick={() => act(`buy ${uid}`, (now) => buyShopCard(now, 'advanced', uid, state.phase === 'operations', tile.id))}>
            {tile.name}<small><Points n={tile.vp} /> <ArrowRight size={15} aria-label="becomes" /> <Points n={Math.max(0, tile.vp - CGE_RULES.batteryExhaustVpPenalty)} /></small>
          </button>
        ))}
      </div>
    </Sheet>
  );
};

const OreSheet: React.FC<Shared & { me: DrillerPlayer; uid: string }> = ({ state, me, uid, commands: { act }, ask, onClose }) => {
  const card = me.hand.find((c) => c.uid === uid);
  if (!card) return null;
  const { name } = getDrillerCardDef(card.defId);
  return (
    <Sheet title={`Which ore for ${name}?`} onClose={onClose}>
      <p>You get no credits for it. It takes a place on your track, and brings its points at the end.</p>
      <div className="dr-choices">
        {me.cargo.map((m, i) => (
          <button key={i} type="button" onClick={() => ask(digQuestion(state, me, 'Yes, play it'), () => act(`play ${uid}`, (now) => playCardForEffect(now, uid, i)))}>
            <OreImg mineral={m} size={30} />{MINERAL_INFO[m].name}<small><Points n={MINERAL_INFO[m].vp} /></small>
          </button>
        ))}
      </div>
    </Sheet>
  );
};

const RemoveSheet: React.FC<Shared & { me: DrillerPlayer }> = ({ state, me, commands: { act }, onClose }) => {
  const [chosen, setChosen] = useState<{ zone: RepairZone; uid: string } | null>(null);
  const free = state.pool.repairs > 0;
  const next = getTopDeckCard(me);
  const groups: { zone: RepairZone; title: string; cards: readonly DrillerCardInstance[] }[] = [
    { zone: 'hand', title: 'In your hand (you draw a new card for it)', cards: me.hand },
    { zone: 'played', title: 'Used in this turn', cards: me.played },
    { zone: 'discard', title: 'Used before', cards: me.discard },
    { zone: 'top-deck', title: 'The next card', cards: next ? [next] : [] },
  ];
  const card = groups.flatMap((g) => g.cards).find((c) => c.uid === chosen?.uid);
  return (
    <Sheet
      title="Remove a card for good" onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose}>Not now</button>
          <button type="button" className="is-go" disabled={!chosen || !card} onClick={() => chosen && act('remove', (now) => repairCard(now, chosen.zone, chosen.uid, !free))}>
            {card ? `Remove ${getDrillerCardDef(card.defId).name}` : 'Choose a card'}{card && !free && ` for ${amount(CGE_RULES.surfacePaidRepairCost, 'credit')}`}
          </button>
        </>
      )}
    >
      <p>Without its old cards, your deck gets better. Cards with a minus cost you points at the end.</p>
      {groups.filter((g) => g.cards.length > 0).map(({ zone, title, cards }) => (
        <section key={zone}>
          <h3>{title}</h3>
          <ul className="dr-list">
            {[...cards].sort((a, b) => getDrillerCardDef(a.defId).vp - getDrillerCardDef(b.defId).vp).map(({ uid, defId }) => {
              const def = getDrillerCardDef(defId);
              return (
                <li key={uid}>
                  <button type="button" className="dr-pick" aria-pressed={chosen?.uid === uid} onClick={() => setChosen({ zone, uid })}>
                    <img src={DRILLERS_ASSETS.cards[defId]} alt="" /><span><b>{def.name}</b><small>{playText(def)}</small></span>{def.vp !== 0 && <Points n={def.vp} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Sheet>
  );
};
