import React, { useLayoutEffect, useRef } from 'react';
import { Gem, Hand, Heart, Waves, X, ZoomIn } from 'lucide-react';
import { CardHandFan } from '../../../hub/CardHandFan';
import { useGlide } from '../../../hub/useGlide';
import { cardName, COLOR_HEX, COLOR_NAME, curseShort, ED_ASSETS, ETERNAL_BY_ID, recipeById, RIVER_RECIPES, suitColors } from '../data';
import { ED_CUTOUT_ASSETS } from '../edCutoutAssets';
import { abilityIdle, jewelTargets, legalActions, legalFaces, openRecipes, recipeWorks, revivedSlots, witchOffers, witchRiverOffers } from '../engine';
import type { HelpTarget } from '../EternalHelpCard';
import { ChoiceBar, eternalName, PickButton } from '../StagePanels';
import { cardsOf, emptySeats, laneName, payText, riverLoses, sealText, waysFor } from '../tell';
import type { Action, Card, EternalState, RecipeId, RiverRecipeId, RowId } from '../types';
import { InspectCorner, WoodblockCard } from './EternalCardVisuals';

/** What this player has chosen so far. All of it is over as soon as the turn goes on. */
export interface Pick {
  card: string | null;
  /** A card of two colors: the lane is chosen, and only its side is missing. */
  aim: RowId | null;
  /** The card goes to somebody. */
  passing: boolean;
  /** The cards that pay for a Jewel, null while nobody makes one. */
  paying: string[] | null;
  recipe: RecipeId | null;
  /** A set of the River that gives a Jewel. */
  river: RiverRecipeId | null;
}
export const NOTHING: Pick = { card: null, aim: null, passing: false, paying: null, recipe: null, river: null };

/** Sets that are still open and have an Eternal to seal. */
export const openSets = (state: EternalState): RecipeId[] => openRecipes(state).filter((id) => jewelTargets(state, id).length > 0);

export interface JewelPlan {
  cards: Card[];
  /** Open sets that exactly these cards make. */
  sets: RecipeId[];
  chosen: RecipeId | null;
}

export function jewelPlan(state: EternalState, pick: Pick): JewelPlan | null {
  if (!pick.paying) return null;
  const cards = state.players[state.active]!.hand.filter((card) => pick.paying!.includes(card.id));
  const sets = cards.length ? openSets(state).filter((id) => recipeWorks(id, cards)) : [];
  return { cards, sets, chosen: pick.recipe && sets.includes(pick.recipe) ? pick.recipe : sets.length === 1 ? sets[0]! : null };
}

const isPower = (card: Card) => card.kind === 'ability' || card.kind === 'special';

interface TrayProps {
  state: EternalState;
  me: number | null;
  pick: Pick;
  jewel: JewelPlan | null;
  onPick: (patch: Partial<Pick>) => void;
  act: (action: Action) => void;
  onHelp: (target: HelpTarget) => void;
  onDiscs: () => void;
}

const Back = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" className="ed-btn ed-back" aria-label={label} title={label} onClick={onClick}><X size={20} aria-hidden="true" /></button>
);

function Seals({ state, refs, onSeal }: { state: EternalState; refs: number[]; onSeal: (ref: number) => void }) {
  // The curses that work for this player come first.
  const slots = revivedSlots(state).filter(({ ref }) => refs.includes(ref));
  slots.sort((a, b) => Number(Boolean(ETERNAL_BY_ID[a.slot.eternal].power)) - Number(Boolean(ETERNAL_BY_ID[b.slot.eternal].power)));
  return slots.map((entry) => (
    <PickButton key={entry.ref} img={ED_ASSETS.eternal(entry.slot.eternal)} label={`Seal ${eternalName(state, entry)}`} text={sealText(entry.slot.eternal)} onClick={() => onSeal(entry.ref)} />
  ));
}

const SetButton = ({ id, text, pressed, onClick }: { id: RecipeId; text?: string; pressed?: boolean; onClick: () => void }) => {
  const recipe = recipeById(id);
  return <PickButton label={recipe.name} text={text ?? recipe.shortRule} pressed={pressed} onClick={onClick} />;
};

/** Everything that can be done with the card that lies in front of this player right now. */
function CardTray({ state, card, pick, onPick, act }: TrayProps & { card: Card }) {
  const { lanes, river, pass } = waysFor(state, card);
  const others = state.players.flatMap((player, seat) => (seat === state.active ? [] : [{ player, seat }]));
  const back = <Back label={`Put ${cardName(card)} back`} onClick={() => onPick(NOTHING)} />;
  const price = state.hearts === 1 ? 'your last Heart' : '1\u00a0Heart';
  const inNeed = emptySeats(state);

  if (pick.passing) {
    return (
      <>
        {others.map(({ player, seat }) => (
          <PickButton
            key={seat} img={ED_ASSETS.tokens.disc[player.color]} label={player.name} text={cardsOf(player) ? `${cardsOf(player)} ${cardsOf(player) === 1 ? 'card' : 'cards'} left` : 'No card left!'}
            onClick={() => act({ type: 'give', cardId: card.id, to: seat })}
          />
        ))}
        {back}
      </>
    );
  }

  const plays = lanes.filter((row) => !pick.aim || row === pick.aim).flatMap((row) => legalFaces(state, card, row).map((face) => ({ row, face })));
  // More than three buttons are too many for a phone: then the lane comes first, and its side after that.
  const sides = pick.aim !== null || plays.length <= 3;
  const power = isPower(card) && state.pending?.kind !== 'second';
  const idle = power ? abilityIdle(state, card) : null;
  const full = state.river.length >= 4;
  return (
    <>
      {power && (
        <button type="button" className="ed-btn is-power" data-testid="ed-use" onClick={() => act({ type: 'ability', cardId: card.id })}>
          <span>Use the {cardName(card)}{idle && <small>{idle}</small>}</span>
        </button>
      )}
      {card.kind === 'skull' && card.suit === 'white' ? null
        : sides ? plays.map(({ row, face }) => {
          const both = card.kind === 'number' && legalFaces(state, card, row).length > 1 ? suitColors(card.suit) : null;
          const [left, right] = both && face === 'b' ? [both[1], both[0]] : both ?? [];
          return (
            <button key={`${row}-${face}`} type="button" className="ed-btn is-go" onClick={() => act({ type: 'field', cardId: card.id, row, face })}>
              {left && <span className="ed-dots" aria-hidden="true"><i style={{ background: COLOR_HEX[left] }} /><i style={{ background: COLOR_HEX[right!] }} /></span>}
              {laneName(state, row)}{left && `, ${COLOR_NAME[left].toLowerCase()} left`}
            </button>
          );
        })
        : lanes.map((row) => <button key={row} type="button" className="ed-btn is-go" onClick={() => onPick({ aim: row })}>{laneName(state, row)}</button>)}
      {pick.aim || !(river || pass) ? back : (
        <div className="ed-tray-rest">
          {river && (
            <button type="button" className={`ed-btn is-river${full && riverLoses(state) ? ' is-danger' : ''}`} onClick={() => act({ type: 'river', cardId: card.id })}>
              <Waves size={17} aria-hidden="true" /> {!full ? 'River' : riverLoses(state) ? 'River: you all lose!' : 'River (washes away)'}
            </button>
          )}
          {pass && (
            <button
              type="button" className="ed-btn is-pass" data-urgent={inNeed.length > 0 || undefined}
              onClick={() => (others.length === 1 ? act({ type: 'give', cardId: card.id, to: others[0]!.seat }) : onPick({ passing: true }))}
            >
              <Heart size={17} aria-hidden="true" /> {others.length === 1 ? `Pass to ${others[0]!.player.name}` : 'Pass it on'} ({price})
            </button>
          )}
          {back}
        </div>
      )}
    </>
  );
}

function JewelTray({ state, jewel, onPick, act }: TrayProps & { jewel: JewelPlan }) {
  const back = <Back label="No Jewel now" onClick={() => onPick(NOTHING)} />;
  const { cards, sets, chosen } = jewel;
  if (chosen) {
    const river = payText(state, cards.length);
    return (
      <>
        {sets.length > 1 && sets.filter((id) => id !== chosen).map((id) => <SetButton key={id} id={id} text="Use this set instead" onClick={() => onPick({ recipe: id })} />)}
        <Seals
          state={state} refs={jewelTargets(state, chosen)}
          onSeal={(target) => act({ type: 'jewel', recipe: chosen, cardIds: cards.map((card) => card.id), target })}
        />
        <div className="ed-tray-rest"><p className="ed-tray-note" data-tone={river.tone}>{river.text}</p>{back}</div>
      </>
    );
  }
  if (sets.length) return <>{sets.map((id) => <SetButton key={id} id={id} onClick={() => onPick({ recipe: id })} />)}{back}</>;

  const open = openSets(state);
  // The cheapest cards of this hand for each set.
  const ready = new Map<RecipeId, string[]>();
  for (const action of legalActions(state)) if (action.type === 'jewel' && !ready.has(action.recipe)) ready.set(action.recipe, action.cardIds);
  const hand = state.players[state.active]!.hand;
  const missing = open.filter((id) => cards.length || !ready.has(id)).map((id) => recipeById(id).name);
  return (
    <>
      {!cards.length && [...ready].map(([id, ids]) => (
        <SetButton key={id} id={id} text={ids.map((card) => cardName(hand.find((item) => item.id === card)!)).join(', ')} onClick={() => onPick({ paying: ids, recipe: id })} />
      ))}
      <div className="ed-tray-rest">
        {missing.length > 0 && <p className="ed-tray-note">{cards.length ? 'Open sets' : ready.size ? 'Not in your hand now' : 'Your cards make no open set now. Open sets'}: {missing.join('; ')}.</p>}
        {back}
      </div>
    </>
  );
}

function WitchTray({ state, pick, onPick, act }: TrayProps) {
  const hand = witchOffers(state);
  const rivers = witchRiverOffers(state);
  const recipe = pick.recipe && hand.includes(pick.recipe) ? pick.recipe : null;
  const river = pick.river && rivers.includes(pick.river) ? pick.river : null;
  if (recipe) {
    return <><Seals state={state} refs={jewelTargets(state, recipe)} onSeal={(target) => act({ type: 'witch', recipe, target })} /><Back label="Another set" onClick={() => onPick(NOTHING)} /></>;
  }
  if (river) {
    return <><Seals state={state} refs={jewelTargets(state, 'any3')} onSeal={(target) => act({ type: 'river-recipe', recipe: river, target })} /><Back label="Another set" onClick={() => onPick(NOTHING)} /></>;
  }
  return (
    <>
      {hand.map((id) => <SetButton key={id} id={id} onClick={() => onPick({ recipe: id })} />)}
      {rivers.map((id) => {
        const set = RIVER_RECIPES.find((item) => item.id === id)!;
        return <PickButton key={id} label={`River: ${set.name}`} text={set.rule} onClick={() => onPick({ river: id })} />;
      })}
    </>
  );
}

function Tray(props: TrayProps) {
  const { state, me, pick, jewel, onPick, act, onHelp, onDiscs } = props;
  const pending = state.pending;
  const card = state.players[state.active]!.hand.find(({ id }) => id === pick.card);
  if (card && (!pending || pending.kind === 'second')) return <CardTray {...props} card={card} />;
  switch (pending?.kind) {
    case undefined:
      if (jewel) return <JewelTray {...props} jewel={jewel} />;
      return (
        <>
          {openSets(state).length > 0 && <button type="button" className="ed-btn is-jewel" data-testid="ed-jewel" onClick={() => onPick({ ...NOTHING, paying: [] })}><Gem size={18} aria-hidden="true" /> Make a Jewel</button>}
          {!state.solo && <button type="button" className="ed-btn" data-testid="ed-discs" onClick={onDiscs}><Hand size={18} aria-hidden="true" /> Point with a disc</button>}
        </>
      );
    case 'revive':
      return (
        <div className="ed-wake">
          {pending.options.map((id) => {
            const et = ETERNAL_BY_ID[id];
            return (
              <div key={id}>
                <button type="button" className="ed-wake-face" aria-label={`About ${et.name}`} onClick={() => onHelp({ kind: 'eternal', id })}><img src={ED_ASSETS.eternal(id)} alt="" draggable={false} /><InspectCorner /></button>
                <p><b>{et.name}</b> {et.power ? et.curse : `${curseShort(et)} on any lane`}.</p>
                <button type="button" className="ed-btn is-go" onClick={() => act({ type: 'revive', eternal: id })}>Wake {et.name}</button>
              </div>
            );
          })}
        </div>
      );
    case 'witch':
      return <WitchTray {...props} />;
    case 'gk-jewel':
      return <Seals state={state} refs={jewelTargets(state, 'triple')} onSeal={(target) => act({ type: 'target', target })} />;
    case 'camp':
      return pending.options.map((row) => <button key={row} type="button" className="ed-btn is-go" onClick={() => act({ type: 'camp', row })}>Camp on {laneName(state, row)}</button>);
    case 'swap':
      return <p className="ed-tray-note">Every card on a lane that says “Take” is open to you.</p>;
    case 'river-recipe':
      if (pick.river) {
        const recipe = pick.river;
        return <><Seals state={state} refs={jewelTargets(state, 'any3')} onSeal={(target) => act({ type: 'river-recipe', recipe, target })} /><Back label="Another set" onClick={() => onPick(NOTHING)} /></>;
      }
      return <ChoiceBar game={state} act={act} me={me} riverPick={null} onRiverPick={(river) => onPick({ river })} />;
    default:
      return <ChoiceBar game={state} act={act} me={me} riverPick={null} onRiverPick={() => {}} />;
  }
}

/** Where a card that is new in this hand has been before. */
function cameFrom(before: EternalState, seat: number, id: string): string | undefined {
  const has = (cards: Card[]) => cards.some((card) => card.id === id);
  if (has(before.river)) return 'river';
  const owner = before.players.findIndex(({ hand, deck }) => has(hand) || has(deck));
  return owner < 0 ? undefined : owner === seat ? 'deck' : `seat-${owner}`;
}

export interface DockProps extends TrayProps {
  /** Whose cards these are. */
  seat: number;
  /** This device may act for them now. */
  mine: boolean;
  /** "Your hand", or whose it is. */
  title: string;
  /** While others play: when this seat is next. */
  wait: string;
  /** Something lies over the hand: new cards wait until it is gone. */
  covered: boolean;
  /** A tap on a card of the hand. */
  onTap: (card: Card) => void;
  onPile: () => void;
  className?: string;
  style?: React.CSSProperties;
}

/** The hand, and beside it what can be done with it. */
export function Dock({ seat, mine, title, wait, covered, onTap, onPile, className = '', style, ...tray }: DockProps) {
  const { state, pick, onHelp } = tray;
  const { hand, deck } = state.players[seat]!;
  const choosing = mine && state.pending !== null && state.pending.kind !== 'second';
  const paying = mine && !choosing ? pick.paying : null;
  const top = state.discard[state.discard.length - 1];

  const handRef = useRef<HTMLDivElement>(null);
  const shown = useRef(state);
  useGlide(handRef, `${state.seed}/${seat}`, { hold: covered });
  useLayoutEffect(() => { if (!covered) shown.current = state; });

  const chosen = (card: Card) => (paying ? paying.includes(card.id) : mine && pick.card === card.id);
  /** What a card is good for right now, for its frame. */
  const use = (card: Card) => {
    if (!mine || choosing || paying) return undefined;
    const { lanes, river, pass } = waysFor(state, card);
    if (isPower(card) && !state.pending) return 'power';
    return lanes.length ? 'lane' : river ? 'river' : pass ? undefined : 'none';
  };

  return (
    <section className={`ed-dock ${className}`} style={style} aria-label={title} data-mine={mine || undefined} data-wake={(mine && state.pending?.kind === 'revive') || undefined}>
      <div className="ed-tray" role="group" aria-label="What you can do">
        {mine ? <Tray {...tray} /> : <p className="ed-tray-note"><b>{title}</b> {wait}</p>}
      </div>
      <div className="ed-hand" ref={handRef} data-glide-spot="hand" style={{ '--n': Math.max(3, hand.length) } as React.CSSProperties}>
        <CardHandFan
          items={hand} getKey={(card) => card.id} flat ariaLabel={title} testId="ed-hand"
          empty={<p className="ed-tray-note">{state.outcome ? 'No card left.' : 'No card in the hand.'}</p>}
          isSelected={chosen} isDim={(card) => use(card) === 'none'}
          renderItem={(card, i) => (
            <div className="ed-hand-card" data-use={use(card)} data-paid={(paying && chosen(card)) || undefined} data-glide={card.id} data-glide-from={cameFrom(shown.current, seat, card.id)}>
              <button type="button" className="ed-hand-btn" aria-pressed={mine && !choosing ? chosen(card) : undefined} aria-label={cardName(card)} data-testid={`ed-card-${i}`} onClick={() => onTap(card)}>
                <WoodblockCard card={card} />
                {use(card) === 'river' && <span className="ed-hand-mark" title="Fits no lane, only the River"><Waves size={14} aria-label="Fits no lane, only the River" /></span>}
              </button>
              <button type="button" className="ed-hand-info" aria-label={`About ${cardName(card)}`} onClick={() => onHelp({ kind: 'card', card })}><ZoomIn size={14} aria-hidden="true" /></button>
            </div>
          )}
        />
      </div>
      <div className="ed-piles">
        <span className="ed-pile" data-glide-spot="deck" data-empty={!deck.length || undefined}><img src={ED_CUTOUT_ASSETS.cardBackEternal} alt="" draggable={false} /><b>Deck {deck.length}</b></span>
        <button type="button" className="ed-pile" data-empty={!top || undefined} onClick={onPile}>{top && <WoodblockCard card={top} plain />}<b>Used {state.discard.length}</b></button>
      </div>
    </section>
  );
}
