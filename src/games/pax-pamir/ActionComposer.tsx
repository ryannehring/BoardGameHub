import { useEffect, useMemo, useState } from 'react';
import { ABILITY_NAME, COALITION_NAME, GIFT_COST, REGIONS, REGION_NAME, SUIT_NAME, abilityText, borderEnds } from './data';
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
} from './engine';
import type { Action, ActKind, BattlePick, BuildPiece, CourtCard, MoveStep, PamirState, Prompt, RegionId, TaxTake } from './types';

/**
 * Printed-rules controls: the prompt answer panel and the court-card action composer.
 * Every option the rules forbid stays visible but disabled, with the reason beside it.
 */

const ACT_LABEL: Record<ActKind, string> = {
  tax: 'Tax',
  gift: 'Gift',
  build: 'Build',
  move: 'Move',
  betray: 'Betray',
  battle: 'Battle',
};

const rs = (n: number) => `${n} ₹`;

export function borderName(border: string): string {
  const [a, b] = borderEnds(border);
  return `${REGION_NAME[a]} – ${REGION_NAME[b]}`;
}

/* ------------------------------------------------------------------ prompts */

export function PromptPanel({
  game,
  prompt,
  canAnswer,
  onAnswer,
}: {
  game: PamirState;
  prompt: Prompt;
  canAnswer: boolean;
  onAnswer: (value: string) => void;
}) {
  const who = game.players[prompt.seat];
  return (
    <div className="pp-prompt-panel" data-testid="pp-prompt-panel" role="group" aria-label={prompt.title}>
      <div className="pp-prompt-head">
        <strong>{prompt.title}</strong>
        <span className="pp-fine">{canAnswer ? prompt.text : `Waiting for ${who?.name ?? 'a player'} to answer.`}</span>
      </div>
      {canAnswer ? (
        <div className="pp-prompt-options">
          {prompt.options.map((option, index) => (
            <span key={option.value} className="pp-prompt-option">
              <button
                type="button"
                className={option.disabled ? 'pp-btn' : index === 0 ? 'pp-btn is-gold' : 'pp-btn'}
                disabled={Boolean(option.disabled)}
                title={option.disabled ?? undefined}
                data-testid={`pp-answer-${option.value}`}
                onClick={() => onAnswer(option.value)}
              >
                {index < 9 ? <kbd className="pp-kbd">{index + 1}</kbd> : null}
                {option.label}
              </button>
              {option.disabled ? <span className="pp-why">{option.disabled}</span> : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ the composer */

export interface MapHook {
  region?: (region: RegionId) => boolean;
  border?: (border: string) => boolean;
}

interface ComposerProps {
  game: PamirState;
  card: CourtCard;
  act: (action: Action) => void;
  onCancel: () => void;
  /** Lets map clicks feed the composer; returns true when used. */
  bindMap: (hook: MapHook | null) => void;
  onHighlight: (regions: RegionId[], borders: string[]) => void;
}

export function ActionComposer({ game, card, act, onCancel, bindMap, onHighlight }: ComposerProps) {
  const seat = game.active;
  const me = game.players[seat]!;
  const [mode, setMode] = useState<ActKind | null>(() => {
    const open = card.actions.filter((kind) => !actionBlocker(game, card, kind));
    return open.length === 1 ? open[0]! : null;
  });
  useEffect(() => {
    setMode(() => {
      const open = card.actions.filter((kind) => !actionBlocker(game, card, kind));
      return open.length === 1 ? open[0]! : null;
    });
    // Only a new card resets the chosen action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id]);
  useEffect(
    () => () => {
      bindMap(null);
      onHighlight([], []);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const held = hostageDue(game, card);
  const free = isFavoredCard(game, seat, card);

  return (
    <div className="pp-composer" data-testid="pp-composer">
      <div className="pp-composer-head">
        <span className="pp-dock-label">
          <strong>{cardName(card)}</strong>
          {free ? ' · favored: a bonus action' : ` · uses one of your ${2 - game.actionsTaken} action${2 - game.actionsTaken === 1 ? '' : 's'}`}
        </span>
        {card.ability ? (
          <span className="pp-fine pp-ability-note">
            <strong>{ABILITY_NAME[card.ability]}:</strong> {abilityText(card)}
          </span>
        ) : null}
        {held ? (
          <span className="pp-fine pp-hostage-note" data-testid="pp-hostage-note">
            {game.players[held.seat]!.name} holds this card hostage: a {rs(held.cost)} bribe is asked for when you act.
          </span>
        ) : null}
      </div>
      <div className="pp-composer-acts" role="group" aria-label="Card actions">
        {card.actions.length === 0 ? <span className="pp-fine">This card has no actions.</span> : null}
        {card.actions.map((kind) => {
          const why = actionBlocker(game, card, kind);
          return (
            <span key={kind} className="pp-prompt-option">
              <button
                type="button"
                className={mode === kind ? 'pp-btn is-gold' : 'pp-btn'}
                disabled={Boolean(why)}
                title={why ?? undefined}
                aria-pressed={mode === kind}
                data-testid={`pp-act-${kind}`}
                onClick={() => setMode(kind)}
              >
                {ACT_LABEL[kind]}
                {kind === 'tax' || kind === 'move' || kind === 'battle' ? ` (rank ${card.rank})` : ''}
              </button>
              {why ? <span className="pp-why">{why}</span> : null}
            </span>
          );
        })}
        <button type="button" className="pp-btn is-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {mode === 'tax' ? <TaxForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode === 'gift' ? <GiftForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode === 'build' ? <BuildForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode === 'move' ? <MoveForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode === 'betray' ? <BetrayForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode === 'battle' ? <BattleForm game={game} card={card} act={act} onHighlight={onHighlight} bindMap={bindMap} /> : null}
      {mode == null && me ? <span className="pp-fine">Choose an action on the card.</span> : null}
    </div>
  );
}

type FormProps = Omit<ComposerProps, 'onCancel'>;

function useNoMap({ bindMap, onHighlight }: Pick<FormProps, 'bindMap' | 'onHighlight'>) {
  useEffect(() => {
    bindMap(null);
    onHighlight([], []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/* ---- tax */

function sourceLabel(game: PamirState, take: TaxTake): string {
  if (take.kind === 'player') return `${game.players[take.seat]!.name} (${rs(take.n)} above their shelter)`;
  const slot = game.market[take.row]![take.col]!;
  return `${slot.card ? cardName(slot.card) : 'Market'} (${take.row === 0 ? 'top' : 'bottom'} row, column ${take.col}: ${rs(take.n)})`;
}

function TaxForm({ game, card, act, ...rest }: FormProps) {
  useNoMap(rest);
  const sources = useMemo(() => taxSources(game), [game]);
  const key = (take: TaxTake) => (take.kind === 'player' ? `p${take.seat}` : `m${take.row}-${take.col}`);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const takes = sources.filter((source) => (counts[key(source)] ?? 0) > 0).map((source) => ({ ...source, n: counts[key(source)]! }));
  return (
    <div className="pp-form" data-testid="pp-tax-form">
      <span className="pp-fine">
        Take up to {rs(card.rank)} in total, from market cards or from players with a court card in a region you rule. Rupees up to a player’s economic stars are sheltered.
      </span>
      {sources.map((source) => {
        const n = counts[key(source)] ?? 0;
        return (
          <span key={key(source)} className="pp-stepper">
            <span>{sourceLabel(game, source)}</span>
            <button type="button" className="pp-btn is-quiet" aria-label="Take one fewer" disabled={n <= 0} onClick={() => setCounts({ ...counts, [key(source)]: n - 1 })}>
              −
            </button>
            <strong>{n}</strong>
            <button
              type="button"
              className="pp-btn is-quiet"
              aria-label="Take one more"
              disabled={n >= source.n || total >= card.rank}
              title={n >= source.n ? 'That is all there is.' : total >= card.rank ? `A rank ${card.rank} card taxes at most ${rs(card.rank)}.` : undefined}
              onClick={() => setCounts({ ...counts, [key(source)]: n + 1 })}
            >
              +
            </button>
          </span>
        );
      })}
      <button
        type="button"
        className="pp-btn is-gold"
        data-testid="pp-tax-confirm"
        disabled={total < 1}
        title={total < 1 ? 'Choose at least one rupee to take.' : undefined}
        onClick={() => act({ type: 'tax', cardId: card.id, from: { kind: 'split', takes } })}
      >
        Tax {rs(total)}
      </button>
    </div>
  );
}

/* ---- gift */

function GiftForm({ game, card, act, ...rest }: FormProps) {
  useNoMap(rest);
  return (
    <div className="pp-form" data-testid="pp-gift-form">
      <span className="pp-fine">Place a cylinder on an empty gift space and pay its price to the market. Each gift is one influence; gifts are lost if your loyalty changes.</span>
      {giftOptions(game).map((option) => (
        <span key={option.value} className="pp-prompt-option">
          <button
            type="button"
            className="pp-btn"
            disabled={Boolean(option.disabled)}
            title={option.disabled ?? undefined}
            data-testid={`pp-gift-${option.value}`}
            onClick={() => act({ type: 'gift', cardId: card.id, space: Number(option.value) })}
          >
            {rs(GIFT_COST[Number(option.value)]!)} gift
          </button>
          {option.disabled ? <span className="pp-why">{option.disabled}</span> : null}
        </span>
      ))}
    </div>
  );
}

/* ---- build */

function BuildForm({ game, card, act, bindMap, onHighlight }: FormProps) {
  const me = game.players[game.active]!;
  const spots = useMemo(() => buildSpots(game), [game]);
  const limit = buildLimit(game);
  const [pieces, setPieces] = useState<BuildPiece[]>([]);
  const cost = buildCost(game, pieces.length);
  const nextCost = buildCost(game, pieces.length + 1);
  const full = pieces.length >= limit ? `A build places at most ${limit} pieces.` : nextCost > me.rupees ? `You have only ${rs(me.rupees)}.` : null;
  const add = (piece: BuildPiece) => {
    if (!full) setPieces((list) => [...list, piece]);
  };
  useEffect(() => {
    onHighlight(spots.regions, spots.borders);
    bindMap({
      region: (region) => {
        if (!spots.regions.includes(region)) return false;
        add({ kind: 'army', region });
        return true;
      },
      border: (border) => {
        if (!spots.borders.includes(border)) return false;
        add({ kind: 'road', border });
        return true;
      },
    });
    return () => bindMap(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, full]);
  return (
    <div className="pp-form" data-testid="pp-build-form">
      <span className="pp-fine">
        Up to {limit} {COALITION_NAME[me.loyalty]} armies and roads, 2 ₹ each{limit > 3 ? ' (Nation Building: every other piece is free)' : ''}: armies in regions you rule, roads on their borders. Click the map or the buttons.
      </span>
      {spots.regions.map((region) => (
        <button key={region} type="button" className="pp-btn" disabled={Boolean(full)} title={full ?? undefined} onClick={() => add({ kind: 'army', region })}>
          + Army in {REGION_NAME[region]}
        </button>
      ))}
      {spots.borders.map((border) => (
        <button key={border} type="button" className="pp-btn" disabled={Boolean(full)} title={full ?? undefined} onClick={() => add({ kind: 'road', border })}>
          + Road {borderName(border)}
        </button>
      ))}
      {full && pieces.length ? <span className="pp-why">{full}</span> : null}
      {pieces.length ? (
        <span className="pp-chips" aria-label="Pieces to build">
          {pieces.map((piece, index) => (
            <button
              key={index}
              type="button"
              className="pp-chip"
              aria-label={`Remove ${piece.kind === 'army' ? `army in ${REGION_NAME[piece.region]}` : `road ${borderName(piece.border)}`}`}
              onClick={() => setPieces((list) => list.filter((_item, at) => at !== index))}
            >
              {piece.kind === 'army' ? `Army · ${REGION_NAME[piece.region]}` : `Road · ${borderName(piece.border)}`} ✕
            </button>
          ))}
        </span>
      ) : null}
      <button
        type="button"
        className="pp-btn is-gold"
        data-testid="pp-build-confirm"
        disabled={!pieces.length}
        title={!pieces.length ? 'Add at least one army or road.' : undefined}
        onClick={() => act({ type: 'build', cardId: card.id, pieces })}
      >
        Build {pieces.length} · {rs(cost)}
      </button>
    </div>
  );
}

/* ---- move */

type MoveSource = { kind: 'army' | 'tribe'; region: RegionId } | { kind: 'spy'; owner: number; index: number };

function MoveForm({ game, card, act, bindMap, onHighlight }: FormProps) {
  const seat = game.active;
  const [steps, setSteps] = useState<MoveStep[]>([]);
  const [from, setFrom] = useState<MoveSource | null>(null);
  const board = useMemo(() => {
    try {
      return previewSteps(game, seat, steps);
    } catch {
      return game;
    }
  }, [game, seat, steps]);
  const me = board.players[seat]!;
  const nationalism = !!me.marks?.includes('nationalism');
  const left = card.rank - steps.length;
  const armies = REGIONS.filter((region) => board.armies[region][me.loyalty] > 0 && armyDestinations(board, seat, region).length);
  const tribes = nationalism ? REGIONS.filter((region) => (board.tribes[region][seat] ?? 0) > 0 && armyDestinations(board, seat, region).length) : [];
  const spies = board.players.flatMap((person, owner) =>
    person.court.flatMap((host, index) => (host.spies.some((spy) => spy.seat === seat) ? [{ owner, index, host }] : []))
  );
  const regionTargets = from && from.kind !== 'spy' ? armyDestinations(board, seat, from.region) : [];
  const spyTargets = from && from.kind === 'spy' ? spyDestinations(board, seat, from) : [];
  const addStep = (step: MoveStep) => {
    setSteps((list) => [...list, step]);
    setFrom(null);
  };
  useEffect(() => {
    onHighlight(from && from.kind !== 'spy' ? regionTargets : [...armies, ...tribes], []);
    bindMap({
      region: (region) => {
        if (left <= 0) return false;
        if (from && from.kind !== 'spy' && regionTargets.includes(region)) {
          addStep({ kind: from.kind, from: from.region, to: region });
          return true;
        }
        if (armies.includes(region)) {
          setFrom({ kind: 'army', region });
          return true;
        }
        return false;
      },
    });
    return () => bindMap(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, from, left]);
  const stepLabel = (step: MoveStep) => {
    if (step.kind !== 'spy') return `${step.kind === 'army' ? 'Army' : 'Tribe'} ${REGION_NAME[step.from]} → ${REGION_NAME[step.to]}`;
    const to = step.to!;
    return `Spy ${cardName(game.players[step.owner]!.court[step.index]!)} → ${cardName(game.players[to.owner]!.court[to.index]!)}`;
  };
  return (
    <div className="pp-form" data-testid="pp-move-form">
      <span className="pp-fine">
        {left > 0 ? `${left} move${left === 1 ? '' : 's'} left. ` : 'No moves left. '}
        Armies cross a border with a {COALITION_NAME[me.loyalty]} road{me.court.some((c) => c.ability === 'indian-supplies') ? ' (Indian Supplies: no road needed)' : ''}; spies step to the next card in the ring of courts.
      </span>
      {left > 0 && !from ? (
        <>
          {armies.map((region) => (
            <button key={`a-${region}`} type="button" className="pp-btn" onClick={() => setFrom({ kind: 'army', region })}>
              Army in {REGION_NAME[region]}
            </button>
          ))}
          {tribes.map((region) => (
            <button key={`t-${region}`} type="button" className="pp-btn" onClick={() => setFrom({ kind: 'tribe', region })}>
              Tribe in {REGION_NAME[region]} (Nationalism)
            </button>
          ))}
          {spies.map(({ owner, index, host }) => (
            <button key={`s-${owner}-${index}`} type="button" className="pp-btn" onClick={() => setFrom({ kind: 'spy', owner, index })}>
              Spy on {cardName(host)} ({board.players[owner]!.name})
            </button>
          ))}
          {!armies.length && !tribes.length && !spies.length ? <span className="pp-why">Nothing more can move.</span> : null}
        </>
      ) : null}
      {from ? (
        <>
          <span className="pp-fine">To:</span>
          {regionTargets.map((region) => (
            <button key={region} type="button" className="pp-btn" onClick={() => from.kind !== 'spy' && addStep({ kind: from.kind, from: from.region, to: region })}>
              {REGION_NAME[region]}
            </button>
          ))}
          {spyTargets.map((spot) => (
            <button
              key={`${spot.owner}-${spot.index}`}
              type="button"
              className="pp-btn"
              onClick={() => from.kind === 'spy' && addStep({ kind: 'spy', owner: from.owner, index: from.index, dir: 1, to: spot })}
            >
              {cardName(board.players[spot.owner]!.court[spot.index]!)} ({board.players[spot.owner]!.name})
            </button>
          ))}
          <button type="button" className="pp-btn is-quiet" onClick={() => setFrom(null)}>
            Back
          </button>
        </>
      ) : null}
      {steps.length ? (
        <span className="pp-chips" aria-label="Planned moves">
          {steps.map((step, index) => (
            <span key={index} className="pp-chip is-static">
              {index + 1}. {stepLabel(step)}
            </span>
          ))}
          <button type="button" className="pp-btn is-quiet" onClick={() => setSteps((list) => list.slice(0, -1))}>
            Undo last
          </button>
        </span>
      ) : null}
      <button
        type="button"
        className="pp-btn is-gold"
        data-testid="pp-move-confirm"
        disabled={!steps.length}
        title={!steps.length ? 'Plan at least one move.' : undefined}
        onClick={() => act({ type: 'move', cardId: card.id, steps })}
      >
        Move {steps.length}
      </button>
    </div>
  );
}

/* ---- betray */

function BetrayForm({ game, card, act, ...rest }: FormProps) {
  useNoMap(rest);
  const me = game.players[game.active]!;
  const targets = betrayTargets(game);
  const short = me.rupees < 2 ? `Betraying costs 2 ₹; you have ${rs(me.rupees)}.` : null;
  return (
    <div className="pp-form" data-testid="pp-betray-form">
      <span className="pp-fine">Pay 2 ₹ to the market and discard a card holding one of your spies. If it shows a prize you will be asked whether to take it.</span>
      {targets.map(({ owner, index, card: target }) => (
        <button
          key={target.id}
          type="button"
          className="pp-btn"
          disabled={Boolean(short)}
          title={short ?? undefined}
          onClick={() => act({ type: 'betray', cardId: card.id, owner, index })}
        >
          Betray {cardName(target)} ({game.players[owner]!.name}){target.prize ? ' · prize' : ''}
        </button>
      ))}
      {short ? <span className="pp-why">{short}</span> : null}
    </div>
  );
}

/* ---- battle */

type Site = { kind: 'region'; region: RegionId } | { kind: 'card'; owner: number; index: number };

function pickLabel(game: PamirState, pick: BattlePick): string {
  if (pick.kind === 'army') return `${COALITION_NAME[pick.coalition]} army`;
  if (pick.kind === 'road') return `${COALITION_NAME[pick.coalition]} road ${borderName(pick.border)}`;
  if (pick.kind === 'tribe') return `${game.players[pick.seat]!.name}’s tribe`;
  const host = game.players[pick.owner]!.court[pick.index]!;
  return `${game.players[host.spies[pick.spy]!.seat]!.name}’s spy`;
}

function BattleForm({ game, card, act, bindMap, onHighlight }: FormProps) {
  const seat = game.active;
  const sites = useMemo(() => battleSites(game), [game]);
  const [site, setSite] = useState<Site | null>(sites.length === 1 ? sites[0]! : null);
  const [picks, setPicks] = useState<BattlePick[]>([]);
  const cap = site ? battleCap(game, seat, site, card.rank) : 0;
  const targets = site ? battleTargets(game, seat, site) : [];
  const groups = new Map<string, { pick: BattlePick; count: number }>();
  for (const pick of targets) {
    const key = pick.kind === 'spy' ? `spy-seat-${game.players[pick.owner]!.court[pick.index]!.spies[pick.spy]!.seat}` : pickKey(pick);
    const entry = groups.get(key);
    if (entry) entry.count += 1;
    else groups.set(key, { pick, count: 1 });
  }
  const regionSites = sites.filter((item) => item.kind === 'region').map((item) => (item as { region: RegionId }).region);
  useEffect(() => {
    onHighlight(regionSites, []);
    bindMap({
      region: (region) => {
        if (!regionSites.includes(region)) return false;
        setSite({ kind: 'region', region });
        setPicks([]);
        return true;
      },
    });
    return () => bindMap(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sites]);
  const siteName = (item: Site) => (item.kind === 'region' ? REGION_NAME[item.region] : `${cardName(game.players[item.owner]!.court[item.index]!)} (${game.players[item.owner]!.name})`);
  const usedOf = (key: string) =>
    picks.filter((pick) => (pick.kind === 'spy' ? `spy-seat-${game.players[pick.owner]!.court[pick.index]!.spies[pick.spy]!.seat}` : pickKey(pick)) === key).length;
  const addFrom = (key: string) => {
    if (picks.length >= cap) return;
    // Spies are individual pieces: take the next one of that player not yet chosen.
    const next = targets.find((pick) => {
      const k = pick.kind === 'spy' ? `spy-seat-${game.players[pick.owner]!.court[pick.index]!.spies[pick.spy]!.seat}` : pickKey(pick);
      return k === key && (pick.kind !== 'spy' || !picks.some((chosen) => pickKey(chosen) === pickKey(pick)));
    });
    if (next) setPicks((list) => [...list, next]);
  };
  return (
    <div className="pp-form" data-testid="pp-battle-form">
      <span className="pp-fine">
        Choose a region where you have loyal armies, or a card where you have spies. Remove up to the card’s rank, and no more than your own armies or spies there. You cannot remove pieces of your coalition or tribes of players loyal to it.
      </span>
      {sites.map((item) => {
        const active = site && JSON.stringify(site) === JSON.stringify(item);
        return (
          <button
            key={JSON.stringify(item)}
            type="button"
            className={active ? 'pp-btn is-gold' : 'pp-btn'}
            onClick={() => {
              setSite(item);
              setPicks([]);
            }}
          >
            Battle at {siteName(item)}
          </button>
        );
      })}
      {site ? (
        <>
          <span className="pp-fine">
            Remove up to {cap} ({picks.length} chosen):
          </span>
          {[...groups].map(([key, { pick, count }]) => {
            const used = usedOf(key);
            const why = picks.length >= cap ? `You can remove at most ${cap}.` : used >= count ? 'None left there.' : null;
            return (
              <span key={key} className="pp-stepper">
                <span>
                  {pickLabel(game, pick)} ({count})
                </span>
                <button type="button" className="pp-btn is-quiet" aria-label="Remove one fewer" disabled={!used} onClick={() => {
                  const at = [...picks].reverse().findIndex((chosen) => (chosen.kind === 'spy' ? `spy-seat-${game.players[chosen.owner]!.court[chosen.index]!.spies[chosen.spy]!.seat}` : pickKey(chosen)) === key);
                  if (at >= 0) setPicks((list) => list.filter((_item, index) => index !== list.length - 1 - at));
                }}>
                  −
                </button>
                <strong>{used}</strong>
                <button type="button" className="pp-btn is-quiet" aria-label="Remove one more" disabled={Boolean(why)} title={why ?? undefined} onClick={() => addFrom(key)}>
                  +
                </button>
              </span>
            );
          })}
          <button
            type="button"
            className="pp-btn is-gold"
            data-testid="pp-battle-confirm"
            disabled={!picks.length}
            title={!picks.length ? 'Choose at least one piece to remove.' : undefined}
            onClick={() => act({ type: 'battle', cardId: card.id, site, picks })}
          >
            Battle · remove {picks.length}
          </button>
        </>
      ) : null}
    </div>
  );
}

export { SUIT_NAME };
