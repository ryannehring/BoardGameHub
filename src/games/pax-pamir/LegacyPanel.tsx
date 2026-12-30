import React, { useEffect, useState } from 'react';
import { COALITIONS, COALITION_NAME, GIFT_COST, REGIONS, REGION_NAME, borderEnds } from './data';
import { bordersFor, cardName, pickKey, rulerOf, tribesIn } from './engine';
import { Dock } from './components/Dock';
import type { MapHook } from './components/Composer';
import type { Action, BattlePick, CourtCard, PamirState, RegionId, Side } from './types';
import { roadName, rupees } from './words';

/*
 * Matches that were begun under the old rules can be played to their end. Nothing new comes here.
 */

interface LegacyProps {
  game: PamirState;
  card: CourtCard;
  act: (action: Action) => void;
  onMap: (hook: MapHook | null) => void;
  onCancel: () => void;
}

const Pick: React.FC<{ on?: boolean; off?: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, off, onClick, children }) => (
  <button type="button" aria-pressed={on} disabled={off} onClick={onClick}><span>{children}</span></button>
);

/** A card from the hand: where it goes, its road and its spies. */
export const LegacyPlay: React.FC<LegacyProps> = ({ game, card, act, onMap, onCancel }) => {
  const me = game.players[game.active]!;
  const borders = bordersFor(game, card.region);
  const [road, setRoad] = useState(borders[0] ?? '');
  const [host, setHost] = useState(card.id);
  const spies = card.impacts.filter((impact) => impact === 'spy').length;
  const hasRoad = card.impacts.includes('road');
  const ruler = rulerOf(game, card.region);
  const bribe = ruler === null || ruler === me.id ? 0 : tribesIn(game, card.region, ruler);
  useEffect(() => {
    onMap({ about: 'map', marks: { regions: [card.region], borders: hasRoad ? borders : [], border: hasRoad ? road : null }, region: () => false, border: setRoad });
    return () => onMap(null);
  }, [card.id, road, onMap]);
  const play = (side: Side) => act({ type: 'play', cardId: card.id, side, roads: hasRoad ? [road] : undefined, spies: spies ? Array<string>(spies).fill(host) : undefined });
  const poor = me.rupees < bribe;
  return (
    <Dock label={`Play ${cardName(card)}`} head={<h2>Play {cardName(card)}</h2>} onClose={onCancel}>
      <div className="pp-dock-body">
        <p>{bribe ? `${game.players[ruler!]!.name} rules ${REGION_NAME[card.region]}, so it costs you ${rupees(bribe)}.` : 'You owe nobody a bribe for it.'}</p>
        {hasRoad && (
          <label className="pp-field">Where does the road go?
            <select value={road} onChange={(e) => setRoad(e.target.value)}>{borders.map((border) => <option key={border} value={border}>{roadName(border)}</option>)}</select>
          </label>
        )}
        {spies > 0 && (
          <label className="pp-field">On which card does the spy go?
            <select value={host} onChange={(e) => setHost(e.target.value)}>
              <option value={card.id}>On this card</option>
              {game.players.flatMap(({ name, court }) => court.filter((other) => other.region === card.region).map((other) => <option key={other.id} value={other.id}>{cardName(other)} ({name})</option>))}
            </select>
          </label>
        )}
      </div>
      <footer>
        <button type="button" className="pp-btn is-gold" data-testid="pp-play-left" disabled={poor} onClick={() => play('left')}>Play it left</button>
        <button type="button" className="pp-btn is-gold" data-testid="pp-play-right" disabled={poor} onClick={() => play('right')}>Play it right</button>
      </footer>
    </Dock>
  );
};

/** A card in the court, with all its actions one below the other. */
export const LegacyCourt: React.FC<LegacyProps> = ({ game, card, act, onMap, onCancel }) => {
  const seat = game.active;
  const me = game.players[seat]!;
  const [builds, setBuilds] = useState<RegionId | null>(null);
  const [armies, setArmies] = useState(1);
  const [border, setBorder] = useState('');
  const [site, setSite] = useState<{ kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number } | null>(null);
  const [picks, setPicks] = useState<BattlePick[]>([]);
  const [from, setFrom] = useState<RegionId | null>(null);

  const ruled = REGIONS.filter((region) => rulerOf(game, region) === seat);
  const fighting = REGIONS.filter((region) => game.armies[region][me.loyalty] + tribesIn(game, region, seat) > 0);
  const marching = REGIONS.filter((region) => game.armies[region][me.loyalty] > 0);
  const targets = from ? bordersFor(game, from).filter((at) => (game.roads[at]?.[me.loyalty] ?? 0) > 0).map((at) => borderEnds(at).find((end) => end !== from)!) : [];
  const spied = game.players.flatMap((person, owner) => person.court.flatMap((other, index) => (other.spies.some((spy) => spy.seat === seat) ? [{ person, owner, other, index }] : [])));
  const cap = !site ? 0 : Math.min(card.rank, site.kind === 'region'
    ? game.armies[site.region][me.loyalty] + tribesIn(game, site.region, seat)
    : game.players[site.owner]!.court[site.index]?.spies.filter((spy) => spy.seat === seat).length ?? 0);
  const canBuild = card.actions.includes('build');
  const canBattle = card.actions.includes('battle');
  const canMove = card.actions.includes('move');
  const setBattle = (next: typeof site) => {
    setSite(next);
    setPicks([]);
  };
  const add = (pick: BattlePick, there: number) => {
    if (picks.length < cap && picks.filter((other) => pickKey(other) === pickKey(pick)).length < there) setPicks([...picks, pick]);
  };
  const lit = [...(canBuild ? ruled : []), ...(canBattle ? fighting : []), ...(canMove ? (from ? targets : marching) : [])];
  useEffect(() => {
    onMap({
      about: 'map',
      marks: { regions: lit, borders: builds ? bordersFor(game, builds) : [], border: border || null },
      region: (region) => {
        if (canBuild && ruled.includes(region)) setBuilds(region);
        else if (canBattle && fighting.includes(region)) setBattle({ kind: 'region', region });
        else if (canMove && from && targets.includes(region)) act({ type: 'move', cardId: card.id, steps: [{ kind: 'army', from, to: region }] });
        else if (canMove && marching.includes(region)) setFrom(region);
        else return false;
        return true;
      },
      border: (at) => setBorder(border === at ? '' : at),
    });
    return () => onMap(null);
  }, [card.id, builds, border, from, game, onMap]);

  const amount = armies + (border ? 1 : 0);
  const gift = GIFT_COST[me.gifts];
  const enemies = !site ? [] : site.kind === 'region'
    ? [
        ...COALITIONS.filter((side) => side !== me.loyalty && game.armies[site.region][side] > 0).map((side) => ({ words: `${COALITION_NAME[side]} army`, there: game.armies[site.region][side], pick: { kind: 'army', region: site.region, coalition: side } as BattlePick })),
        ...game.players.filter((person) => person.loyalty !== me.loyalty && tribesIn(game, site.region, person.id) > 0).map((person) => ({ words: `tribe of ${person.name}`, there: tribesIn(game, site.region, person.id), pick: { kind: 'tribe', seat: person.id, region: site.region } as BattlePick })),
      ]
    : (game.players[site.owner]!.court[site.index]?.spies ?? []).flatMap((spy, at) => (spy.seat === seat ? [] : [{ words: `spy of ${game.players[spy.seat]!.name}`, there: 1, pick: { kind: 'spy', owner: site.owner, index: site.index, spy: at } as BattlePick }]));

  return (
    <Dock label={`Use ${cardName(card)}`} head={<h2>{cardName(card)}</h2>} onClose={onCancel}>
      <div className="pp-dock-body">
        {!card.actions.length && <p>This card has no actions.</p>}
        {card.actions.includes('tax') && (
          <>
            <h3>Tax</h3>
            <div className="pp-options">
              <Pick onClick={() => act({ type: 'tax', cardId: card.id, from: { kind: 'market' } })}>Tax the market</Pick>
              {game.players.filter((person) => person.id !== seat && person.court.some((other) => rulerOf(game, other.region) === seat)).map((person) => (
                <Pick key={person.id} onClick={() => act({ type: 'tax', cardId: card.id, from: { kind: 'player', seat: person.id } })}>Tax {person.name}</Pick>
              ))}
            </div>
          </>
        )}
        {card.actions.includes('gift') && (
          <>
            <h3>Gift</h3>
            <div className="pp-options"><Pick off={gift === undefined || me.rupees < gift} onClick={() => act({ type: 'gift', cardId: card.id })}>{gift === undefined ? 'You have all three gifts' : `Give a gift for ${rupees(gift)}`}</Pick></div>
          </>
        )}
        {canBuild && (
          <>
            <h3>Build</h3>
            {!ruled.length && <p>You rule no region.</p>}
            <div className="pp-options">{ruled.map((region) => <Pick key={region} on={builds === region} onClick={() => setBuilds(region)}>{REGION_NAME[region]}</Pick>)}</div>
            {builds && (
              <>
                <div className="pp-options">{[1, 2, 3].map((n) => <Pick key={n} on={armies === n} onClick={() => setArmies(n)}>{n} {n === 1 ? 'army' : 'armies'}</Pick>)}</div>
                <label className="pp-field">And a road?
                  <select value={border} onChange={(e) => setBorder(e.target.value)}><option value="">No road</option>{bordersFor(game, builds).map((at) => <option key={at} value={at}>{roadName(at)}</option>)}</select>
                </label>
                <button type="button" className="pp-btn is-gold" disabled={amount > 3} onClick={() => act({ type: 'build', cardId: card.id, region: builds, armies, border: border || undefined })}>
                  {amount > 3 ? 'At most 3 pieces' : `Build for ${rupees(amount * 2)}`}
                </button>
              </>
            )}
          </>
        )}
        {canBattle && (
          <>
            <h3>Battle</h3>
            {!fighting.length && !spied.length && <p>You have no piece that could fight.</p>}
            <div className="pp-options">
              {fighting.map((region) => <Pick key={region} on={site?.kind === 'region' && site.region === region} onClick={() => setBattle({ kind: 'region', region })}>{REGION_NAME[region]}</Pick>)}
              {spied.map(({ person, owner, other, index }) => <Pick key={other.id} on={site?.kind === 'card' && site.owner === owner && site.index === index} onClick={() => setBattle({ kind: 'card', owner, index })}>{cardName(other)} ({person.name})</Pick>)}
            </div>
            {site && (
              <>
                <p>{enemies.length ? `Remove up to ${cap}:` : 'No enemy piece is there.'}</p>
                <div className="pp-options">{enemies.map(({ words, there, pick }) => <Pick key={pickKey(pick)} on={picks.some((other) => pickKey(other) === pickKey(pick))} onClick={() => add(pick, there)}>1 {words}</Pick>)}</div>
                <button
                  type="button" className="pp-btn is-gold" disabled={!picks.length}
                  onClick={() => act({ type: 'battle', cardId: card.id, site, picks: [...picks].sort((a, b) => (a.kind === 'spy' && b.kind === 'spy' ? b.spy - a.spy : 0)) })}
                >
                  Battle: remove {picks.length}
                </button>
              </>
            )}
          </>
        )}
        {canMove && (
          <>
            <h3>Move</h3>
            <div className="pp-options">{marching.map((region) => <Pick key={region} on={from === region} onClick={() => setFrom(region)}>Army in {REGION_NAME[region]}</Pick>)}</div>
            {from && <p>{targets.length ? `From ${REGION_NAME[from]} to:` : `No road of your side leaves ${REGION_NAME[from]}.`}</p>}
            {from && <div className="pp-options">{targets.map((to) => <Pick key={to} onClick={() => act({ type: 'move', cardId: card.id, steps: [{ kind: 'army', from, to }] })}>{REGION_NAME[to]}</Pick>)}</div>}
            {spied.map(({ person, owner, other, index }) => (
              <div key={other.id} className="pp-options">
                {([[-1, 'back'], [1, 'on']] as const).map(([dir, word]) => <Pick key={dir} onClick={() => act({ type: 'move', cardId: card.id, steps: [{ kind: 'spy', owner, index, dir }] })}>Spy on {cardName(other)} ({person.name}): one card {word}</Pick>)}
              </div>
            ))}
          </>
        )}
        {card.actions.includes('betray') && (
          <>
            <h3>Betray, for 2 rupees</h3>
            {!spied.length && <p>You need a spy on the card you want to betray.</p>}
            <div className="pp-options">
              {spied.flatMap(({ person, owner, other, index }) => [false, ...(other.prize ? [true] : [])].map((takePrize) => (
                <Pick key={`${other.id}-${takePrize}`} off={me.rupees < 2} onClick={() => act({ type: 'betray', cardId: card.id, owner, index, takePrize })}>{cardName(other)} ({person.name}){takePrize && ', and take the prize'}</Pick>
              )))}
            </div>
          </>
        )}
      </div>
    </Dock>
  );
};
