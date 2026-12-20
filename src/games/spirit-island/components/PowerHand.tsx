import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, CircleDot, Layers, Leaf, Sparkles } from 'lucide-react';
import { CardHandSlot } from '../../../hub/CardHandFan';
import { cardPlaysUsed, getMaxCardPlays, getPlayerElements, meetsElementThreshold } from '../engine/coreOps';
import { ALL_POWERS } from '../engine/powers';
import type { GameState, PlayerState } from '../engine/types';
import { handCardCommand, type HandCardAction } from '../powerPresentation';
import { cardAtTable } from '../tableRules';
import { PowerCardView, type PowerHandVisualState } from './PowerCardView';
import type { BoardPage } from './SpiritBoardDetails';

const piles = ['hand', 'played', 'discard'] as const;
type Pile = typeof piles[number];
const pileNames = { hand: 'Hand', played: 'Played', discard: 'Discard' };
const emptyPileText = { hand: 'Your hand is empty.', played: 'No powers played this turn.', discard: 'Your discard pile is empty.' };

const pileFanConfig: Record<Pile, { maxStepDeg: number; maxHalfSpreadDeg: number; arcDepth: number; maxDropPx: number }> = {
  // Expressive symmetrical arc for Hand, calm fan for Discard, poised spread for Played
  hand: { maxStepDeg: 3.8, maxHalfSpreadDeg: 8, arcDepth: 1.8, maxDropPx: 12 },
  discard: { maxStepDeg: 2.4, maxHalfSpreadDeg: 5, arcDepth: 1.1, maxDropPx: 7 },
  played: { maxStepDeg: 1.4, maxHalfSpreadDeg: 2.75, arcDepth: 0.6, maxDropPx: 4 },
};

function computeDynamicOverlap(total: number, pile: Pile, shelfWidth: number, cardWidth: number): number {
  if (total <= 1) return 0;

  let sideMargin: number;
  if (pile === 'played') {
    sideMargin = total <= 4 ? 4 : total === 5 ? -4 : -10;
  } else {
    sideMargin = total <= 3 ? -7 : total === 4 ? -9 : total === 5 ? -14 : total === 6 ? -19 : -24;
  }

  // Smoothly tighten overlap when the fan would exceed available horizontal shelf space
  if (shelfWidth > 0 && cardWidth > 0) {
    const usable = Math.max(cardWidth + 32, shelfWidth - 52);
    const totalWidth = total * cardWidth + (total - 1) * (2 * sideMargin);
    if (totalWidth > usable) {
      const neededSide = (usable - total * cardWidth) / (2 * (total - 1));
      const maxTightSide = -Math.round(cardWidth * 0.36);
      sideMargin = Math.max(maxTightSide, Math.min(sideMargin, Math.floor(neededSide)));
    }
  }

  return sideMargin;
}

function cardHandState(pile: Pile, commandKind: HandCardAction | null, isResolved: boolean): PowerHandVisualState {
  if (pile === 'discard') return 'discard';
  if (pile === 'played') {
    if (commandKind === 'resolve') return 'ready';
    if (isResolved) return 'resolved';
    return 'selected';
  }
  return commandKind === 'play' ? 'playable' : 'dimmed';
}

interface PowerHandProps {
  state: GameState;
  player: PlayerState;
  readOnly: boolean;
  innateReady: boolean;
  onOpenBoard: (page: BoardPage) => void;
  onToggle: (id: string) => void;
  onResolve: (id: string) => void;
  onZoomCard?: (id: string) => void;
  /** When given, the glowing "Innate power" button uses the power instead of opening the Spirit Board. */
  onUseInnate?: () => void;
}

export function PowerHand({ state, player, readOnly, innateReady, onOpenBoard, onToggle, onResolve, onZoomCard, onUseInnate }: PowerHandProps) {
  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  const [pile, setPile] = useState<Pile>(powersPhase ? 'played' : 'hand');
  const cards = player[pile];
  const elements = getPlayerElements(player);
  const maxPlays = getMaxCardPlays(player);
  const baseId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<Pile, HTMLButtonElement | null>>>({});
  const focusAfterMove = useRef<{ cardId: string; pile: Pile; index: number; trigger: Element | null } | null>(null);
  const [overflow, setOverflow] = useState({ back: false, forward: false });
  const [shelfMetrics, setShelfMetrics] = useState({ width: 0, cardWidth: 168 });

  useEffect(() => {
    if (state.phase === 'spirit_phase') setPile('hand');
    if (powersPhase) setPile('played');
  }, [state.phase, player.id, powersPhase]);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (rail) rail.scrollLeft = 0;
    focusAfterMove.current = null;
  }, [player.id, pile]);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    function measure() {
      if (!rail) return;
      const computed = getComputedStyle(rail);
      const scrollable = computed.overflowX === 'auto' || computed.overflowX === 'scroll';
      const back = scrollable && rail.scrollLeft > 2;
      const forward = scrollable && rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 2;
      setOverflow(last => last.back === back && last.forward === forward ? last : { back, forward });

      const firstSlot = rail.querySelector<HTMLElement>('.hub-hand-slot');
      const nextWidth = Math.round(rail.clientWidth);
      const nextCardWidth = firstSlot?.offsetWidth ? Math.round(firstSlot.offsetWidth) : 168;
      setShelfMetrics(last =>
        last.width === nextWidth && last.cardWidth === nextCardWidth
          ? last
          : { width: nextWidth, cardWidth: nextCardWidth }
      );
    }
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(rail);
    rail.addEventListener('scroll', measure, { passive: true });
    return () => { observer?.disconnect(); rail.removeEventListener('scroll', measure); };
  }, [cards.length, pile, player.id]);

  useLayoutEffect(() => {
    const pending = focusAfterMove.current;
    if (!pending || pending.pile !== pile || cards.includes(pending.cardId)) return;
    focusAfterMove.current = null;
    if (document.activeElement !== document.body && document.activeElement !== pending.trigger) return;
    const remaining = railRef.current?.querySelectorAll<HTMLElement>('[data-card-id]');
    const next = remaining?.[Math.min(pending.index, remaining.length - 1)];
    const focusTarget = next?.querySelector<HTMLButtonElement>('.si-power-action:enabled')
      ?? next?.querySelector<HTMLButtonElement>('button.si-power-face')
      ?? tabRefs.current[pile];
    focusTarget?.focus({ preventScroll: true });
  }, [cards, pile]);

  function stepCards(direction: number) {
    const rail = railRef.current;
    if (!rail) return;
    const firstCard = rail.querySelector<HTMLElement>('.hub-hand-slot, [data-card-id]');
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    const step = (firstCard?.offsetWidth ?? rail.clientWidth / 2) + gap;
    rail.scrollBy({ left: direction * step, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function navigatePiles(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: Pile;
    if (event.key === 'ArrowRight') next = piles[(index + 1) % piles.length];
    else if (event.key === 'ArrowLeft') next = piles[(index + piles.length - 1) % piles.length];
    else if (event.key === 'Home') next = piles[0];
    else if (event.key === 'End') next = piles[piles.length - 1];
    else return;
    event.preventDefault();
    setPile(next);
    tabRefs.current[next]?.focus();
  }

  const visibleCards = cards.flatMap(id => {
    const card = ALL_POWERS[id];
    return card ? [{ id, card }] : [];
  });
  const total = visibleCards.length;
  const fanConfig = pileFanConfig[pile];
  const overlapPx = computeDynamicOverlap(total, pile, shelfMetrics.width, shelfMetrics.cardWidth);

  return (
    <div className="si-power-hand">
      <span className="si-tableau-sr" role="status" aria-atomic="true">
        {state.phase === 'spirit_phase' && player.growthDone && !readOnly
          ? `${cardPlaysUsed(player)} of ${maxPlays} card plays used. ${player.energy} Energy remaining.`
          : ''}
      </span>
      <div className="si-hand-heading">
        <div className="si-pile-tabs" role="tablist" aria-label="Power card piles">
          {piles.map((key, index) => (
            <button key={key} ref={element => { tabRefs.current[key] = element; }}
              type="button" role="tab" id={`${baseId}-${key}`} aria-controls={`${baseId}-cards`}
              aria-selected={pile === key} tabIndex={pile === key ? 0 : -1}
              data-pile-tab={key} data-has-cards={player[key].length > 0}
              onKeyDown={event => navigatePiles(event, index)} onClick={() => setPile(key)}>
              {pileNames[key]} <span key={player[key].length} className="si-pile-count">{player[key].length}{key === 'played' && `/${maxPlays}`}</span>
            </button>
          ))}
        </div>
        <nav className="si-hand-board-links" aria-label="Spirit board">
          <button type="button" onClick={() => onOpenBoard('tracks')}><CircleDot size={14} />Presence tracks</button>
          {innateReady && onUseInnate ? (
            <button type="button" data-ready onClick={onUseInnate} title="Elements met — use your innate power">
              <Sparkles size={14} />Use innate power
            </button>
          ) : (
            <button type="button" data-ready={innateReady} onClick={() => onOpenBoard('innate')}><Sparkles size={14} />Innate power</button>
          )}
          <button type="button" onClick={() => onOpenBoard('rules')}><Leaf size={14} />Special rule</button>
        </nav>
        <button type="button" className="si-compact-board-link" onClick={() => onOpenBoard('tracks')}><BookOpen size={15} />Spirit board</button>
      </div>
      <div className="si-hand-shelf hub-hand-fan" data-mobile="scroll" data-pile={pile} data-count={total}
        role="tabpanel" ref={railRef} id={`${baseId}-cards`}
        aria-labelledby={`${baseId}-${pile}`} tabIndex={overflow.back || overflow.forward ? 0 : -1}>
        {visibleCards.map(({ id, card }, index) => {
          const command = handCardCommand(state, player, card, readOnly);
          const isResolved = player.resolvedPowers.includes(id);
          const thresholdMet = pile === 'played' && card.threshold && meetsElementThreshold(elements, card.threshold.elements);
          const handState = cardHandState(pile, command.kind, isResolved);
          const unaffordable = pile === 'hand' && !readOnly && state.phase === 'spirit_phase'
            && player.growthDone && !player.readyForNextPhase && !state.pending && player.energy < cardAtTable(state, card).cost;
          const isSelected = handState === 'selected' || handState === 'ready';
          const isPlayable = handState === 'playable' || handState === 'ready';
          const isDim = handState === 'dimmed' || handState === 'resolved' || handState === 'discard';

          return (
            <CardHandSlot
              key={id}
              index={index}
              count={total}
              selected={isSelected}
              playable={isPlayable}
              dim={isDim}
              maxStepDeg={fanConfig.maxStepDeg}
              maxHalfSpreadDeg={fanConfig.maxHalfSpreadDeg}
              arcDepth={fanConfig.arcDepth}
              maxDropPx={fanConfig.maxDropPx}
              overlapPx={overlapPx}
            >
              <PowerCardView compact card={cardAtTable(state, card)} isPlayed={pile === 'played'} isResolved={isResolved}
                isRepeat={command.isRepeat} usesSlowAsFast={command.usesSlowAsFast} canUseNow={command.kind === 'resolve'}
                thresholdMet={thresholdMet} disabled={!command.kind} unaffordable={unaffordable}
                handState={handState} actionLabel={command.label}
                onZoom={onZoomCard && (() => {
                  focusAfterMove.current = { cardId: id, pile, index, trigger: document.activeElement };
                  onZoomCard(id);
                })}
                onClick={command.kind ? () => {
                  if (command.kind === 'resolve') onResolve(id);
                  else {
                    focusAfterMove.current = { cardId: id, pile, index, trigger: document.activeElement };
                    onToggle(id);
                  }
                } : undefined} />
            </CardHandSlot>
          );
        })}
        {!total && <div className="si-empty-hand"><Layers size={26} /><span>{emptyPileText[pile]}</span></div>}
      </div>
      {(overflow.back || overflow.forward) && (
        <div className="si-hand-navigation" aria-label="Scroll cards">
          <button type="button" aria-label="Previous cards" disabled={!overflow.back} onClick={() => stepCards(-1)}><ChevronLeft size={15} /></button>
          <button type="button" aria-label="Next cards" disabled={!overflow.forward} onClick={() => stepCards(1)}><ChevronRight size={15} /></button>
        </div>
      )}
    </div>
  );
}
