import { useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { BLIGHT_CARDS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import type { GameState, InvaderCard } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { emptyFearDeck, ROMAN, shortLandName, terrorGoal } from '../tableRules';
import { blightText, stepDone, stepNow } from '../tableTalk';
import { invaderCardThumb } from '../workshopArt';
import type { CardInspection } from './CardReader';
import { marksFor } from './IslandMap';
import { RulesInPlay } from './RulesInPlay';
import { TableDialog } from './TableDialog';
import './islandSheet.css';

/** A window to look something up: it comes from below on a phone and lies in the middle elsewhere. */
export function LookUp({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <TableDialog className="si-lookup" label={title} onDismiss={onClose}>
    <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label={`Close ${title}`}><X size={22} /></button></header>
    <div className="si-lookup-body">{children}</div>
  </TableDialog>;
}

/** One place of the Invaders' track, with the kind of land in words. */
function InvaderSlot({ label, card, stage, now }: { label: string; card: InvaderCard | null; stage?: InvaderCard['stage']; now: boolean }) {
  const art = invaderCardThumb(card, stage);
  return <span className="si-inv-slot" data-now={now}>
    {art ? <img src={art} alt="" data-glide={card?.id} /> : <i />}
    <span><small>{label}</small><b>{card ? card.label : stage ? 'Hidden' : 'None'}</b></span>
  </span>;
}

/** The Invader cards. When they move on, each one travels to its next space. */
export function InvaderTrack({ state, className, onOpen }: { state: GameState; className: string; onOpen: () => void }) {
  const track = useRef<HTMLButtonElement>(null);
  useGlide(track, `${state.seed}`);
  const now = stepNow(state);
  return <button ref={track} type="button" className={className} onClick={onOpen} title="Which lands the Invaders hit" aria-label="Invader cards: which lands they hit">
    {state.immigrationSlot && <InvaderSlot label="+Build" card={state.immigrationCard ?? null} now={now === 'immigration'} />}
    <InvaderSlot label="Ravage" card={state.ravageCard} now={now === 'ravage'} />
    <InvaderSlot label="Build" card={state.buildCard} now={now === 'build'} />
    <InvaderSlot label="Explore" card={state.exploreCard} stage={state.invaderDeck[0]?.stage} now={now === 'explore'} />
  </button>;
}

/** The lands that this step of the Invaders hits next, as the map marks them. */
export const landsMarked = (state: GameState, kind: 'ravage' | 'build') => Object.values(state.lands).filter(land =>
  marksFor(state, land).some(mark => mark.kind === kind || (kind === 'build' && mark.kind === 'blocked')));

/** How you win, how you lose, and what the Invaders do next. */
export function IslandSheet({ state, onClose, onInspect, onLand }: {
  state: GameState; onClose: () => void; onInspect: (item: CardInspection) => void; onLand: (id: string) => void;
}) {
  const tokens = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;
  const blight = state.isBlightedIsland && state.blightCardId ? BLIGHT_CARDS[state.blightCardId] : null;
  const lastFear = state.discardedFearCards.at(-1);
  const rows = [
    { label: 'Ravage', step: 'ravage', card: state.ravageCard },
    { label: 'Build', step: 'build', card: state.buildCard },
  ] as const;
  return <LookUp title="The island" onClose={onClose}>
    <section><h3><img src={tokens.blight} alt="" />{state.isBlightedIsland ? 'The island is blighted' : 'The island is healthy'}</h3>
      <p>{state.blightPool} Blight left. When it is used up, {state.isBlightedIsland || !state.blightCardId ? 'you all lose.' : 'the island becomes blighted: a card with a bad effect is turned over.'}</p>
      {blight && <><p><b>{blight.name}:</b> {blightText(blight.id)}</p>
        <button type="button" onClick={() => onInspect({ kind: 'blight', id: blight.id })}>Read the Blight card</button></>}
    </section>
    <section><h3><img src={tokens.fear} alt="" />Terror Level {ROMAN[state.terrorLevel]}</h3>
      <p>{terrorGoal(state)} {emptyFearDeck(state)}</p>
      <p>{state.fearPool} more Fear earns the next Fear card. {state.earnedFearCards.length} {state.earnedFearCards.length === 1 ? 'waits' : 'wait'} for the Invaders’ turn, {state.fearDeck.length} left in the deck.</p>
      {lastFear && <button type="button" onClick={() => onInspect({ kind: 'fear', id: lastFear })}>Read the last Fear card</button>}
    </section>
    <section><h3>Invader cards</h3>
      {rows.map(({ label, step, card }) => {
        const lands = landsMarked(state, step);
        return <div key={label} className="si-lookup-inv">
          <InvaderSlot label={label} card={card} now={false} />
          <span>{lands.map(({ id }) => <button type="button" key={id} onClick={() => onLand(id)}>{shortLandName(id)}</button>)}
            {card && !lands.length && (stepDone(state, step) ? 'Done for this turn' : 'No land is hit')}</span>
        </div>;
      })}
      <div className="si-lookup-inv"><InvaderSlot label="Explore" card={state.exploreCard} stage={state.invaderDeck[0]?.stage} now={false} />
        <span>{state.invaderDeck.length} cards left. When they must turn one over and none is left, you all lose.</span></div>
    </section>
    <RulesInPlay state={state} />
    <section><h3>Power cards</h3><p>{state.minorDeck.length} minor and {state.majorDeck.length} major cards are left to choose from.</p></section>
    <section><h3>Spirits</h3><ul>{state.players.map(player => <li key={player.id}><b>{player.name}</b>, {SPIRITS[player.spiritId].name}: {player.energy} Energy, {player.hand.length} in hand, {player.played.length} played, {player.discard.length} used.{player.drowned ? ` ${player.drowned}/${state.players.length} Health drowned.` : ''}</li>)}</ul></section>
  </LookUp>;
}
