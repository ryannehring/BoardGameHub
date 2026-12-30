import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Minus, Plus, Undo2 } from 'lucide-react';
import { COALITION_NAME, GIFT_COST, REGION_NAME, REGIONS } from '../data';
import {
  actionBlocker,
  armyDestinations,
  battleCap,
  battleSites,
  battleTargets,
  betrayTargets,
  buildCost,
  buildLimit,
  buildSpots,
  cardName,
  giftOptions,
  hostageDue,
  isFavoredCard,
  pickKey,
  previewSteps,
  spyDestinations,
  taxSources,
} from '../engine';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { actWords, capital, pieces, prizeWords, upTo } from '../tell';
import type { Action, ActKind, BattlePick, BuildPiece, Card, CourtCard, MoveStep, PamirState, RegionId, TaxTake } from '../types';
import { ACT_NAME, seatCylinderSrc } from '../viewHelpers';
import { armyPart, counted, listed, roadName, rupees, SIDE, type Part } from '../words';
import { CardLine, Thumb } from './CardFaces';
import type { MapMarks } from './ClothMap';
import { Confirm, Dock } from './Dock';

/** A form that can also be filled in on the map. The handlers say whether they had a use for the tap. */
export interface MapHook {
  /** Where the pieces of this action are: spies lie on the cards in the courts. */
  about: 'map' | 'courts';
  marks: MapMarks;
  region: (region: RegionId) => boolean;
  border: (border: string) => void;
}
type SetMapHook = (hook: MapHook | null) => void;

function useMapHook(onMap: SetMapHook, about: MapHook['about'], marks: MapMarks, region: MapHook['region'], border: MapHook['border'] = () => {}) {
  const latest = useRef({ region, border });
  latest.current = { region, border };
  useEffect(() => {
    onMap({ about, marks, region: (at) => latest.current.region(at), border: (at) => latest.current.border(at) });
    return () => onMap(null);
  }, [onMap, about, JSON.stringify(marks)]);
}

interface FormProps {
  game: PamirState;
  card: CourtCard;
  /** What stands above the form: the actions of the card. */
  top: React.ReactNode;
  act: (action: Action) => void;
  onMap: SetMapHook;
}

const Body: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="pp-dock-body">{children}</div>;

/** One kind of piece or money, and how much of it. */
const Stepper: React.FC<{ image: string; label: string; note?: string; n: number; max: number; more: boolean; onSet: (n: number) => void }> = ({ image, label, note, n, max, more, onSet }) => (
  <div className="pp-step" data-some={n > 0 || undefined}>
    <img src={image} alt="" />
    <span>{label}{note && <small>{note}</small>}</span>
    <button type="button" onClick={() => onSet(n - 1)} disabled={n <= 0} aria-label={`Less: ${label}`}><Minus size={18} /></button>
    <b aria-live="polite">{n}</b>
    <button type="button" onClick={() => onSet(n + 1)} disabled={n >= max || !more} aria-label={`More: ${label}`}><Plus size={18} /></button>
  </div>
);

const NOTHING_YET = 'Nothing chosen yet.';

/** The list without the last one of a kind. */
function oneLess<T>(list: readonly T[], isOne: (item: T) => boolean): T[] {
  const at = list.map(isOne).lastIndexOf(true);
  return list.filter((_item, i) => i !== at);
}

/* ------------------------------------------------------------------ the six actions */

const TaxForm: React.FC<FormProps> = ({ game, card, top, act }) => {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const key = (take: TaxTake) => (take.kind === 'player' ? `p${take.seat}` : `m${take.row}-${take.col}`);
  const sources = taxSources(game);
  const takes = sources.flatMap((source) => (counts[key(source)] ? [{ ...source, n: Math.min(source.n, counts[key(source)]!) }] : []));
  const total = takes.reduce((sum, take) => sum + take.n, 0);
  const nameOf = (take: TaxTake) => (take.kind === 'player' ? game.players[take.seat]!.name : cardName(game.market[take.row]![take.col]!.card!));
  return (
    <>
      <Body>
        {top}
        {sources.map((source) => (
          <Stepper
            key={key(source)} image={source.kind === 'player' ? seatCylinderSrc(source.seat) : ART.tokens.rupeeCoin} label={nameOf(source)}
            note={source.kind === 'player' ? `${rupees(source.n)} of ${game.players[source.seat]!.rupees} can be taxed` : `${rupees(source.n)} on this card in the market`}
            n={counts[key(source)] ?? 0} max={source.n} more={total < card.rank} onSet={(n) => setCounts({ ...counts, [key(source)]: n })}
          />
        ))}
      </Body>
      <Confirm
        words={total ? listed(takes.map((take) => `${rupees(take.n)} from ${nameOf(take)}`)) : NOTHING_YET} go={total ? `Tax ${rupees(total)}` : 'Tax'} ready={total > 0} testId="pp-tax-confirm"
        onGo={() => act({ type: 'tax', cardId: card.id, from: { kind: 'split', takes } })}
      />
    </>
  );
};

const GiftForm: React.FC<FormProps> = ({ game, card, top, act }) => {
  const options = giftOptions(game);
  const [space, setSpace] = useState(options.find((option) => !option.disabled)?.value ?? null);
  const { loyalty } = game.players[game.active]!;
  const price = GIFT_COST[Number(space)];
  return (
    <>
      <Body>
        {top}
        <div className="pp-answers is-three">
          {options.map((option) => (
            <div key={option.value}>
              <button type="button" disabled={Boolean(option.disabled)} aria-pressed={option.value === space} data-testid={`pp-gift-${option.value}`} onClick={() => setSpace(option.value)}>
                <img src={ART.tokens.rupeeCoin} alt="" /><span>{rupees(GIFT_COST[Number(option.value)]!)}</span>
              </button>
              {option.disabled && <small>{option.disabled}</small>}
            </div>
          ))}
        </div>
      </Body>
      <Confirm
        words={`1 more influence with ${SIDE[loyalty]}.`} go={space ? `Give a gift for ${rupees(price!)}` : 'Give a gift'} ready={space !== null} testId="pp-gift-confirm"
        onGo={() => act({ type: 'gift', cardId: card.id, space: Number(space) })}
      />
    </>
  );
};

const pieceKey = (piece: BuildPiece) => (piece.kind === 'army' ? `army:${piece.region}` : `road:${piece.border}`);

const BuildForm: React.FC<FormProps> = ({ game, card, top, act, onMap }) => {
  const person = game.players[game.active]!;
  const { regions, borders } = buildSpots(game);
  const limit = buildLimit(game);
  const [chosen, setChosen] = useState<BuildPiece[]>([]);
  const cost = buildCost(game, chosen.length);
  const full = chosen.length >= limit ? `More than ${limit} are not possible at once.` : buildCost(game, chosen.length + 1) > person.rupees ? `You have only ${rupees(person.rupees)}.` : null;
  const add = (piece: BuildPiece) => { if (!full) setChosen([...chosen, piece]); };
  useMapHook(onMap, 'map', { regions, borders }, (region) => {
    if (!regions.includes(region)) return false;
    add({ kind: 'army', region });
    return true;
  }, (border) => add({ kind: 'road', border }));
  const side = COALITION_NAME[person.loyalty];
  const row = (piece: BuildPiece, label: string) => {
    const key = pieceKey(piece);
    const n = chosen.filter((other) => pieceKey(other) === key).length;
    return (
      <Stepper
        key={key} image={ART.blocks[person.loyalty]} label={label} n={n} max={limit} more={!full}
        onSet={(next) => (next > n ? add(piece) : setChosen(oneLess(chosen, (other) => pieceKey(other) === key)))}
      />
    );
  };
  const parts = chosen.map((piece): Part => {
    const [one, some] = piece.kind === 'army' ? armyPart(person.loyalty) : [`1 ${side} road`, `${side} roads`];
    const where = piece.kind === 'army' ? `in ${REGION_NAME[piece.region]}` : roadName(piece.border);
    return [`${one} ${where}`, `${some} ${where}`];
  });
  return (
    <>
      <Body>
        {top}
        {regions.map((region) => row({ kind: 'army', region }, `Army in ${REGION_NAME[region]}`))}
        {borders.map((border) => row({ kind: 'road', border }, `Road ${roadName(border)}`))}
      </Body>
      <Confirm
        words={chosen.length ? `${counted(parts)}.${full ? ` ${full}` : ''}` : `${limit > 3 ? 'Every second piece is free' : 'Each piece costs 2 rupees'}, and you have ${person.rupees}. You can also tap the map.`}
        go={chosen.length ? `Build for ${rupees(cost)}` : 'Build'} ready={chosen.length > 0} testId="pp-build-confirm"
        onGo={() => act({ type: 'build', cardId: card.id, pieces: chosen })}
      />
    </>
  );
};

type Mover = { kind: 'army' | 'tribe'; region: RegionId } | { kind: 'spy'; owner: number; index: number };

const MoveForm: React.FC<FormProps> = ({ game, card, top, act, onMap }) => {
  const seat = game.active;
  const [steps, setSteps] = useState<MoveStep[]>([]);
  const [from, setFrom] = useState<Mover | null>(null);
  /** The table as it is after the steps planned so far. */
  const board = useMemo(() => {
    try {
      return previewSteps(game, seat, steps);
    } catch {
      return game;
    }
  }, [game, seat, steps]);
  const me = board.players[seat]!;
  const left = card.rank - steps.length;
  const canGo = (region: RegionId) => armyDestinations(board, seat, region).length > 0;
  const armies = REGIONS.filter((region) => board.armies[region][me.loyalty] > 0 && canGo(region));
  const tribes = me.marks?.includes('nationalism') ? REGIONS.filter((region) => (board.tribes[region][seat] ?? 0) > 0 && canGo(region)) : [];
  const spies = board.players.flatMap((person, owner) => person.court.flatMap((host, index) => (host.spies.some((spy) => spy.seat === seat) ? [{ owner, index, host }] : [])));
  const regions = from && from.kind !== 'spy' ? armyDestinations(board, seat, from.region) : [];
  const cards = from?.kind === 'spy' ? spyDestinations(board, seat, from) : [];
  const add = (step: MoveStep) => {
    setSteps([...steps, step]);
    setFrom(null);
  };
  const whose = (owner: number) => (owner === seat ? 'your court' : `the court of ${board.players[owner]!.name}`);
  const pick = (key: string, image: React.ReactNode, words: React.ReactNode, go: () => void) => <button key={key} type="button" onClick={go}>{image}<span>{words}</span></button>;
  const block = <img src={ART.blocks[me.loyalty]} alt="" />;
  const cylinder = <img src={seatCylinderSrc(seat)} alt="" />;
  const nameOf = (mover: Mover) => (mover.kind === 'spy' ? `The spy on ${cardName(board.players[mover.owner]!.court[mover.index]!)}` : `${mover.kind === 'army' ? 'The army' : 'The tribe'} in ${REGION_NAME[mover.region]}`);
  const stepWords = (step: MoveStep) => step.kind === 'spy'
    ? `a spy from ${cardName(game.players[step.owner]!.court[step.index]!)} to ${cardName(game.players[step.to!.owner]!.court[step.to!.index]!)}`
    : `${step.kind === 'army' ? 'an army' : 'a tribe'} from ${REGION_NAME[step.from]} to ${REGION_NAME[step.to]}`;
  const kind = from?.kind ?? steps.at(-1)?.kind ?? (armies.length + tribes.length ? 'army' : 'spy');
  useMapHook(onMap, kind === 'spy' ? 'courts' : 'map', { regions: from ? regions : left > 0 ? [...armies, ...tribes] : [], region: from && from.kind !== 'spy' ? from.region : null }, (region) => {
    if (left <= 0) return false;
    if (from && from.kind !== 'spy' && regions.includes(region)) add({ kind: from.kind, from: from.region, to: region });
    else if (armies.includes(region)) setFrom({ kind: 'army', region });
    else return false;
    return true;
  });
  return (
    <>
      <Body>
        {top}
        {steps.length > 0 && (
          <div className="pp-planned">
            <ol>{steps.map((step, i) => <li key={i}>{stepWords(step).replace(/^a/, 'A')}</li>)}</ol>
            <button type="button" className="pp-btn is-quiet" onClick={() => { setSteps(steps.slice(0, -1)); setFrom(null); }}><Undo2 size={17} /> Undo</button>
          </div>
        )}
        {from ? (
          <>
            <h3>{nameOf(from)} goes to:</h3>
            <div className="pp-options">
              {from.kind !== 'spy' && regions.map((region) => pick(region, from.kind === 'army' ? block : cylinder, REGION_NAME[region], () => add({ kind: from.kind, from: from.region, to: region })))}
              {from.kind === 'spy' && cards.map((spot) => {
                const host = board.players[spot.owner]!.court[spot.index]!;
                return pick(host.id, <Thumb card={host} />, <>{cardName(host)}<small>in {whose(spot.owner)}</small></>, () => add({ kind: 'spy', owner: from.owner, index: from.index, dir: 1, to: spot }));
              })}
            </div>
            <button type="button" className="pp-btn is-quiet" onClick={() => setFrom(null)}><ArrowLeft size={17} /> Another piece</button>
          </>
        ) : left > 0 ? (
          <>
            <h3>{pieces(left, 'step')} left. Which piece?</h3>
            <div className="pp-options">
              {armies.map((region) => pick(`army-${region}`, block, `Army in ${REGION_NAME[region]}`, () => setFrom({ kind: 'army', region })))}
              {tribes.map((region) => pick(`tribe-${region}`, cylinder, `Tribe in ${REGION_NAME[region]}`, () => setFrom({ kind: 'tribe', region })))}
              {spies.map(({ owner, index, host }) => pick(`spy-${host.id}`, cylinder, <>Spy on {cardName(host)}<small>in {whose(owner)}</small></>, () => setFrom({ kind: 'spy', owner, index })))}
            </div>
            {!armies.length && !tribes.length && !spies.length && <p>Nothing else can move.</p>}
          </>
        ) : null}
      </Body>
      <Confirm
        words={!steps.length ? NOTHING_YET : left > 0 ? `You may make ${pieces(left, 'more step')}.` : 'These are all your steps.'} go={steps.length > 1 ? `Make ${steps.length} steps` : 'Move'} ready={steps.length > 0} testId="pp-move-confirm"
        onGo={() => act({ type: 'move', cardId: card.id, steps })}
      />
    </>
  );
};

const BetrayForm: React.FC<FormProps> = ({ game, card, top, act }) => {
  const targets = betrayTargets(game);
  const [chosen, setChosen] = useState<string | null>(null);
  const target = targets.find((spot) => spot.card.id === chosen);
  return (
    <>
      <Body>
        {top}
        <div className="pp-picks">
          {targets.map(({ owner, card: item }) => (
            <div key={item.id}>
              <button type="button" aria-pressed={item.id === chosen} onClick={() => setChosen(item.id)}>
                <CardLine card={item} note={<>{owner === game.active ? 'Your own card' : `In the court of ${game.players[owner]!.name}`}{item.prize && '. Brings a prize'}</>} />
              </button>
            </div>
          ))}
        </div>
      </Body>
      <Confirm
        words={target ? prizeWords(target.card)?.replace('Whoever betrays it', 'You') ?? 'The card is thrown away. It brings no prize.' : NOTHING_YET}
        go={target ? 'Betray it for 2 rupees' : 'Betray'} ready={Boolean(target)} testId="pp-betray-confirm"
        onGo={() => target && act({ type: 'betray', cardId: card.id, owner: target.owner, index: target.index })}
      />
    </>
  );
};

type Site = ReturnType<typeof battleSites>[number];

const BattleForm: React.FC<FormProps> = ({ game, card, top, act, onMap }) => {
  const seat = game.active;
  const sites = battleSites(game);
  const keyOf = (spot: Site) => (spot.kind === 'region' ? spot.region : `${spot.owner}-${spot.index}`);
  const [at, setAt] = useState<string | null>(sites.length === 1 ? keyOf(sites[0]!) : null);
  const [picks, setPicks] = useState<BattlePick[]>([]);
  const site = sites.find((spot) => keyOf(spot) === at);
  const cap = site ? battleCap(game, seat, site, card.rank) : 0;
  const targets = site ? battleTargets(game, seat, site) : [];
  const nameOf = (spot: Site) => (spot.kind === 'region' ? REGION_NAME[spot.region] : cardName(game.players[spot.owner]!.court[spot.index]!));

  const spySeat = (pick: BattlePick) => (pick.kind === 'spy' ? game.players[pick.owner]!.court[pick.index]!.spies[pick.spy]!.seat : -1);
  /** Spies of one player are all the same, though each is a piece of its own. */
  const kindOf = (pick: BattlePick) => (pick.kind === 'spy' ? `spy-${spySeat(pick)}` : pickKey(pick));
  const kinds = [...new Map(targets.map((pick) => [kindOf(pick), pick]))];
  const wordsOf = (pick: BattlePick): Part => {
    if (pick.kind === 'army') return armyPart(pick.coalition);
    if (pick.kind === 'road') return [`1 ${COALITION_NAME[pick.coalition]} road ${roadName(pick.border)}`, `${COALITION_NAME[pick.coalition]} roads ${roadName(pick.border)}`];
    const { name } = game.players[pick.kind === 'tribe' ? pick.seat : spySeat(pick)]!;
    return pick.kind === 'tribe' ? [`1 tribe of ${name}`, `tribes of ${name}`] : [`1 spy of ${name}`, `spies of ${name}`];
  };
  const imageOf = (pick: BattlePick) => (pick.kind === 'army' || pick.kind === 'road' ? ART.blocks[pick.coalition] : seatCylinderSrc(pick.kind === 'tribe' ? pick.seat : spySeat(pick)));
  const add = (kind: string) => {
    const next = targets.find((pick) => kindOf(pick) === kind && (pick.kind !== 'spy' || !picks.some((other) => pickKey(other) === pickKey(pick))));
    if (next && picks.length < cap) setPicks([...picks, next]);
  };
  const go = (spot: Site) => {
    if (keyOf(spot) === at) return;
    setAt(keyOf(spot));
    setPicks([]);
  };
  const regions = sites.flatMap((spot) => (spot.kind === 'region' ? [spot.region] : []));
  useMapHook(onMap, site?.kind === 'card' || !regions.length ? 'courts' : 'map', { regions, region: site?.kind === 'region' ? site.region : null }, (region) => {
    const spot = sites.find((other) => other.kind === 'region' && other.region === region);
    if (spot) go(spot);
    return Boolean(spot);
  });
  return (
    <>
      <Body>
        {top}
        {sites.length > 1 && (
          <>
            <h3>Where?</h3>
            <div className="pp-options">
              {sites.map((spot) => (
                <button key={keyOf(spot)} type="button" aria-pressed={spot === site} onClick={() => go(spot)}>
                  {spot.kind === 'card' && <Thumb card={game.players[spot.owner]!.court[spot.index]!} />}
                  <span>{nameOf(spot)}<small>{spot.kind === 'region' ? 'on the map' : 'spies on a card'}</small></span>
                </button>
              ))}
            </div>
          </>
        )}
        {site && (
          <>
            <h3>{nameOf(site)}: remove {upTo(cap, 'piece')}{cap < card.rank && `, as many as you have ${site.kind === 'region' ? 'armies' : 'spies'} there`}</h3>
            {kinds.map(([kind, pick]) => {
              const n = picks.filter((other) => kindOf(other) === kind).length;
              const there = targets.filter((other) => kindOf(other) === kind).length;
              return (
                <Stepper
                  key={kind} image={imageOf(pick)} label={wordsOf(pick)[0].replace(/^1 (.)/, (_all, first: string) => first.toUpperCase())} note={there > 1 ? `${there} are there` : undefined}
                  n={n} max={there} more={picks.length < cap}
                  onSet={(next) => (next > n ? add(kind) : setPicks(oneLess(picks, (other) => kindOf(other) === kind)))}
                />
              );
            })}
          </>
        )}
      </Body>
      <Confirm
        words={picks.length ? `You remove ${counted(picks.map(wordsOf))}.` : NOTHING_YET} go={picks.length ? `Battle: remove ${picks.length}` : 'Battle'} ready={picks.length > 0} testId="pp-battle-confirm"
        onGo={() => site && act({ type: 'battle', cardId: card.id, site, picks })}
      />
    </>
  );
};

const FORMS: Record<ActKind, React.FC<FormProps>> = { tax: TaxForm, gift: GiftForm, build: BuildForm, move: MoveForm, betray: BetrayForm, battle: BattleForm };

/* ------------------------------------------------------------------ the card */

/** What this card can do now. */
export const openActs = (game: PamirState, card: CourtCard): ActKind[] => card.actions.filter((kind) => !actionBlocker(game, card, kind));

/** What a card in one's court does: first which action, then the details of it. */
export const Composer: React.FC<{
  game: PamirState; card: CourtCard; mode: ActKind | null; onMode: (mode: ActKind) => void; act: (action: Action) => void; onMap: SetMapHook; onCard: (card: Card) => void; onCancel: () => void;
  children?: React.ReactNode;
}> = ({ game, card, mode, onMode, act, onMap, onCard, onCancel, children }) => {
  const open = openActs(game, card);
  const hostage = hostageDue(game, card);
  const free = isFavoredCard(game, game.active, card);
  const Form = mode && FORMS[mode];
  const top = (
    <>
      {children}
      {open.length > 1 && (
        <div className={mode ? 'pp-acts' : 'pp-options is-wide'} role="group" aria-label="What shall the card do?">
          {open.map((kind) => (
            <button key={kind} type="button" aria-pressed={kind === mode} data-testid={`pp-act-${kind}`} onClick={() => onMode(kind)}>
              {mode ? ACT_NAME[kind] : <span>{ACT_NAME[kind]}<small>{capital(actWords(card, kind))}</small></span>}
            </button>
          ))}
        </div>
      )}
      {mode && <p><b>{ACT_NAME[mode]}:</b> {actWords(card, mode)}</p>}
      {hostage && <p>{game.players[hostage.seat]!.name}’s spies on this card ask for {rupees(hostage.cost)} first.</p>}
      {card.actions.map((kind) => {
        const why = actionBlocker(game, card, kind);
        return why && <p key={kind} className="pp-not"><b>{ACT_NAME[kind]} is not possible now.</b> {why}</p>;
      })}
    </>
  );
  return (
    <Dock
      label={`Use ${cardName(card)}`} testId="pp-composer" onClose={onCancel}
      head={(
        <>
          <button type="button" className="pp-thumb-btn" onClick={() => onCard(card)} aria-label={`Read ${cardName(card)}`}><Thumb card={card} /></button>
          <h2>{cardName(card)}<small>{free ? 'Free: this costs you no action' : game.actionsTaken ? 'This is your last action' : 'This is 1 of your 2 actions'}</small></h2>
        </>
      )}
    >
      {Form ? <Form key={mode} game={game} card={card} top={top} act={act} onMap={onMap} /> : <Body>{top}</Body>}
    </Dock>
  );
};
