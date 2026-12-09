import { useId, useState } from 'react';
import {
  BookOpen, Castle, CircleDot, Flame, Layers, Leaf, Ship, Skull, Swords,
} from 'lucide-react';
import { BLIGHT_CARDS } from '../engine/powers';
import type { GameState, InvaderCard, InvaderCardTerrain } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopMediaUrl } from '../workshopArt';

interface ResourceProps {
  state: GameState;
  onInspectBlightCard?: () => void;
  onInspectLastFearCard?: () => void;
}

const terrorGoals = {
  1: 'Remove all Invaders to win.',
  2: 'Remove all Towns and Cities to win.',
  3: 'Remove all Cities to win.',
};
const roman = { 1: 'I', 2: 'II', 3: 'III' } as const;

export function IslandResources({ state, onInspectBlightCard, onInspectLastFearCard }: ResourceProps) {
  const [expanded, setExpanded] = useState<'fear' | 'blight' | 'terror' | null>(null);
  const detailsId = useId();
  const earned = state.earnedFearCards.length;
  const revealedBlight = state.isBlightedIsland && state.blightCardId ? BLIGHT_CARDS[state.blightCardId] : null;
  const health = state.isBlightedIsland ? 'Blighted' : 'Healthy';
  const resources = [
    { id: 'fear', label: 'Fear to earn', mark: <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.fear} alt="" width="18" height="18" style={{ objectFit: 'contain' }} />, value: state.fearPool, max: state.fearPoolMax },
    { id: 'blight', label: 'Blight pool', mark: <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight} alt="" width="18" height="18" style={{ objectFit: 'contain' }} />, value: state.blightPool },
    { id: 'terror', label: 'Terror level', mark: <Skull size={16} />, value: roman[state.terrorLevel] },
  ] as const;

  return (
    <section className="si-island-status" aria-label="Island status">
      <div className="si-rail-heading">
        <h2>Island status</h2>
        <span className={`si-island-health${state.isBlightedIsland ? ' blighted' : ''}`}>
          {state.isBlightedIsland ? <Flame size={12} /> : <Leaf size={12} />} {health}
        </span>
      </div>
      <div className="si-resource-strip">
        {resources.map(({ id, label, mark, value, ...resource }) => (
          <button type="button" key={id} className={`si-resource si-resource-${id}`}
            aria-expanded={expanded === id} aria-controls={detailsId}
            onClick={() => setExpanded(expanded === id ? null : id)}>
            <span className="si-resource-amount">
              <span className="si-resource-mark" aria-hidden="true">{mark}</span>
              <strong>{value}{'max' in resource && <small>/{resource.max}</small>}</strong>
            </span>
            <span className="si-resource-name">{label}</span>
          </button>
        ))}
      </div>
      {earned > 0 && <div className="si-fear-earned"><Layers size={12} /> {earned} Fear {earned === 1 ? 'card' : 'cards'} earned</div>}
      <div id={detailsId} className="si-resource-detail" hidden={!expanded}>
        {expanded === 'fear' && <>
          <p>Generate {state.fearPool} more Fear to earn a card. {state.fearDeck.length} {state.fearDeck.length === 1 ? 'card remains' : 'cards remain'} in the Fear deck.</p>
          {state.discardedFearCards.length > 0 && onInspectLastFearCard && (
            <button type="button" className="si-rail-link" onClick={onInspectLastFearCard}><BookOpen size={14} /> Last resolved Fear card</button>
          )}
        </>}
        {expanded === 'blight' && <>
          <p>{revealedBlight
            ? `${revealedBlight.name}. ${revealedBlight.ongoingText}`
            : state.useBlightedIslandCard ? 'When the pool empties, reveal the Blighted Island card.' : 'The Invaders win if the Blight pool empties.'}</p>
          {revealedBlight && onInspectBlightCard && (
            <button type="button" className="si-rail-link" onClick={onInspectBlightCard}><BookOpen size={14} /> Inspect Blighted Island card</button>
          )}
        </>}
        {expanded === 'terror' && <p>{terrorGoals[state.terrorLevel]}</p>}
      </div>
    </section>
  );
}

// The Workshop's printed card fronts distinguish dual terrains and Stage II escalation.
const frontArt: Record<InvaderCardTerrain, string> = {
  jungle: '7e4d76fa', mountain: '629b5a0f', sands: 'b8182b66', wetlands: 'f8f7fea2',
  coastal: 'e8c6bc47', jungle_mountain: '34c1b033', jungle_sands: 'e8a6abb2',
  jungle_wetlands: 'ecf83849', mountain_sands: 'ebc13f22', mountain_wetlands: 'ef86b6a6',
  sands_wetlands: 'ea303f34',
};
const escalationArt: Partial<Record<InvaderCardTerrain, string>> = {
  jungle: 'e1b819eb', mountain: 'd923c722', sands: 'ebc99ecc', wetlands: '725819d7',
};
const backArt = { 1: 'b154befd', 2: 'c6ff3381', 3: '1ed9753b' } as const;

function InvaderSlot({ name, card, deckStage, current }: {
  name: 'Ravage' | 'Build' | 'Explore'; card: InvaderCard | null; deckStage?: InvaderCard['stage']; current: boolean;
}) {
  const Icon = name === 'Ravage' ? Swords : name === 'Build' ? Castle : Ship;
  const art = card ? ((card.hasEscalation && escalationArt[card.terrain]) || frontArt[card.terrain]) : deckStage && backArt[deckStage];
  const label = card ? card.label : deckStage ? `Stage ${roman[deckStage]}` : name === 'Explore' ? 'Empty deck' : 'No card';
  const description = card
    ? `${name}: ${card.label}, Stage ${roman[card.stage]}${card.hasEscalation ? ', Escalation' : ''}`
    : deckStage ? `Explore: Stage ${roman[deckStage]}. Terrain is face down.` : `${name}: ${label.toLowerCase()}`;

  return (
    <div className={`si-invader-slot si-slot-${name.toLowerCase()}${current ? ' current' : ''}`} title={description} aria-current={current ? 'step' : undefined}>
      <span className="si-slot-title"><Icon size={12} aria-hidden="true" /> {name}</span>
      <div className={`si-slot-print${art ? '' : ' si-slot-empty'}`} key={card?.id ?? deckStage ?? 'empty'}>
        {art
          ? <img src={workshopMediaUrl('thumbs/' + art)} alt="" width="118" height="180" />
          : <CircleDot size={15} strokeWidth={1.5} aria-hidden="true" />}
      </div>
      <span className="si-slot-caption">{label}</span>
      {card?.hasEscalation && <span className="si-hud-sr">Escalation</span>}
      {!card && deckStage && <span className="si-hud-sr">Face down</span>}
    </div>
  );
}

export function InvaderTrack({ state }: { state: GameState }) {
  const current = state.phase === 'invader_phase' ? state.invaderSubPhase : null;
  return (
    <section className="si-invader-board" aria-label="Invader board">
      <div className="si-rail-heading">
        <h2>Invader board</h2>
        <span className="si-deck-count" title="Cards remaining in the Invader deck"><Layers size={13} /> {state.invaderDeck.length} in deck</span>
      </div>
      <div className="si-invader-slots">
        <InvaderSlot name="Ravage" card={state.ravageCard} current={current === 'ravage'} />
        <InvaderSlot name="Build" card={state.buildCard} current={current === 'build'} />
        <InvaderSlot name="Explore" card={state.exploreCard} deckStage={state.invaderDeck[0]?.stage} current={current === 'explore'} />
      </div>
    </section>
  );
}
