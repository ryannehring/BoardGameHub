import React from 'react';
import { ArrowDown, ArrowUp, Castle, Flag, Footprints, Gem, Gift, Minus, MoonStar, Plus, Sparkles, Swords } from 'lucide-react';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import { abilityTargets, eventTargets, isAimed, locksOf, sharePartners, type Deed } from './choices';
import { CHARACTERS, EVENT_CARDS, LOCATIONS, SYMBOL_META } from './data';
import { getCharacterRemainingActions, getFrodoSearchDiceCount, getNazgulCountInRegion, getNextShadowBanner, getTotalActionsLeftThisTurn } from './engine';
import { SYMBOLS } from './FateHand';
import type { PlaceTag } from './FateMap';
import { andList, capital, countOf, dice, enemies, heroInText, newsInText, placeInText, shadowCardText, symbolsInText, troops, verb } from './tell';
import type { CharacterId, EventCardId, FateAction, FateGameState, LocationId, PlayerCard, PlayerSeat, StoryEvent } from './types';

/** What the person on turn is choosing right now. Nothing is done before the big button is pressed. */
export type Step =
  | { kind: 'travel'; to: LocationId | null; troops: number; cloaks: number; along: boolean }
  /** An ability or an event card that needs a place. */
  | { kind: 'aim'; to: LocationId | null; card: PlayerCard | null }
  | { kind: 'collect'; card: string | null }
  | { kind: 'give'; card: string | null; seat: number }
  | { kind: 'fight'; dice: number }
  | { kind: 'troops' | 'free' | 'ability' };

const isFrodo = (hero: CharacterId) => hero === 'frodo-sam';
export const eventNeedsPlace = (id: EventCardId) => Boolean(EVENT_CARDS[id].needsLocation);

/** The places that can be chosen in this step. */
export function targetsOf(state: FateGameState, hero: CharacterId, step: Step | null): LocationId[] {
  if (step?.kind === 'travel') return LOCATIONS[state.characters[hero].location].connections;
  if (step?.kind !== 'aim') return [];
  return step.card ? eventTargets(state, step.card.eventId!) ?? [] : abilityTargets(state, hero);
}

/** What stands at such a place: how dangerous it is. */
export function tagsOf(state: FateGameState, hero: CharacterId, step: Step | null): Partial<Record<LocationId, PlaceTag>> {
  const tags: Partial<Record<LocationId, PlaceTag>> = {};
  for (const id of targetsOf(state, hero, step)) {
    const { shadowTroops, friendlyTroops } = state.locations[id];
    if (step?.kind === 'travel' && isFrodo(hero)) {
      const n = getFrodoSearchDiceCount(state, id, step.cloaks);
      tags[id] = n ? { text: dice(n), tone: 'bad' } : { text: 'safe', tone: 'good' };
    } else if (step?.kind === 'aim' && step.card?.eventId === 'lighting-the-beacons') tags[id] = { text: troops(friendlyTroops), tone: friendlyTroops ? 'good' : 'bad' };
    else if (shadowTroops) tags[id] = { text: enemies(shadowTroops), tone: 'bad' };
  }
  return tags;
}

const targetVerb: Partial<Record<CharacterId, (place: string) => string>> = {
  gandalf: (p) => `Ride to ${p}`, legolas: (p) => `Shoot 1 enemy at ${p}`, eomer: (p) => `Ride to ${p}`,
};
const eventVerb: Partial<Record<EventCardId, (place: string, hero: string) => string>> = {
  'eagles-of-the-misty-mountains': (p, h) => `Carry ${h} to ${p}`, 'anduril-reforged': (p) => `Strike at ${p}`, 'lighting-the-beacons': (p) => `2 troops to ${p}`,
};

/** The question of the step, in the line that is always in sight. */
export function questionOf(state: FateGameState, hero: CharacterId, step: Step): string {
  const name = heroInText(hero);
  switch (step.kind) {
    case 'travel': return isFrodo(hero) ? 'Where should Frodo and Sam go?' : `Where should ${name} go? Tap a glowing place.`;
    case 'aim':
      if (!step.card) return hero === 'legolas' ? 'Tap the place for the arrow of Legolas.' : hero === 'gandalf' ? 'To which Haven does Gandalf ride?' : 'Where does Éomer ride?';
      return step.card.eventId === 'eagles-of-the-misty-mountains' ? `To which Haven do the Eagles carry ${name}?` : `Tap the place for ${step.card.title}.`;
    case 'collect': return `What ${verb(hero, 'does', 'do')} ${name} collect here: one symbol, or those of a card?`;
    case 'give': return `Which card do you give to ${state.players[step.seat].name}?`;
    case 'fight': return 'How many dice? You need one of our troops here for each.';
    case 'troops': return 'Call more troops?';
    case 'free': return `Free ${placeInText(state.characters[hero].location)}?`;
    case 'ability': return `${CHARACTERS[hero].abilityName}: use it now?`;
  }
}

const Dock: React.FC<{ label: string; kind?: string; children: React.ReactNode }> = ({ label, kind, children }) => (
  <section className="fotf-dock" aria-label={label} data-kind={kind}>{children}</section>
);

/** One big button that says exactly what happens, and a way back. */
const Foot: React.FC<{ label: string; off?: boolean; onGo: () => void; onBack?: () => void }> = ({ label, off, onGo, onBack }) => (
  <footer className="fotf-foot">
    {onBack && <button type="button" className="fotf-btn" onClick={onBack}>Cancel</button>}
    <button type="button" className="fotf-btn is-go" data-main="" disabled={off} onClick={onGo}>{label}</button>
  </footer>
);

const Stepper: React.FC<{ label: string; value: number; max: number; onChange: (n: number) => void }> = ({ label, value, max, onChange }) => (
  <div className="fotf-stepper">
    <span>{label}</span>
    <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus size={18} /></button>
    <b aria-live="polite">{value}</b>
    <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} /></button>
  </div>
);

export const HeroRow: React.FC<{ state: FateGameState; seat: PlayerSeat; hero: CharacterId | null; onHero: (id: CharacterId) => void }> = ({ state, seat, hero, onHero }) => (
  <div className="fotf-heroes" role="group" aria-label="Heroes" data-many={seat.characterIds.length > 2 || undefined}>
    {seat.characterIds.map((id) => {
      const left = getCharacterRemainingActions(state, id);
      const counts = hero !== null && state.phase === 'actions' && state.primaryCharacterId !== null;
      // Among three or four, one more hero gets an action, and not each of them.
      const tells = counts && (seat.characterIds.length < 3 || left === 0 || id === state.primaryCharacterId);
      return (
        <button key={id} type="button" aria-pressed={hero === null ? undefined : id === hero} data-done={(counts && left === 0) || undefined} onClick={() => onHero(id)}>
          <img src={FOTF_ASSETS.portraits[id]} alt="" />
          <span><b>{CHARACTERS[id].name}</b><small>{LOCATIONS[state.characters[id].location].name}</small></span>
          {tells && <i>{left} left</i>}
        </button>
      );
    })}
  </div>
);

const TILES: readonly { id: Deed; label: string; icon: React.ReactNode }[] = [
  { id: 'travel', label: 'Travel', icon: <Footprints size={18} /> },
  { id: 'collect', label: 'Collect', icon: <Gem size={18} /> },
  { id: 'troops', label: 'Call troops', icon: <Flag size={18} /> },
  { id: 'fight', label: 'Fight', icon: <Swords size={18} /> },
  { id: 'free', label: 'Free it', icon: <Castle size={18} /> },
  { id: 'give', label: 'Give card', icon: <Gift size={18} /> },
  { id: 'ability', label: 'Ability', icon: <Sparkles size={18} /> },
];

/** The step that a tile opens. */
export function firstStep(state: FateGameState, hero: CharacterId, deed: Deed): Step {
  switch (deed) {
    case 'travel': return { kind: 'travel', to: null, troops: 0, cloaks: 0, along: false };
    case 'collect': return { kind: 'collect', card: null };
    case 'fight': return { kind: 'fight', dice: Math.min(3, state.locations[state.characters[hero].location].friendlyTroops) };
    case 'give': return { kind: 'give', card: null, seat: sharePartners(state, hero)[0]?.index ?? 0 };
    case 'ability': return isAimed(hero) ? { kind: 'aim', to: null, card: null } : { kind: 'ability' };
    default: return { kind: deed };
  }
}

interface PanelProps {
  state: FateGameState;
  seat: PlayerSeat;
  hero: CharacterId;
  onHero: (id: CharacterId) => void;
  onStep: (step: Step | null) => void;
  onAct: (action: FateAction) => void;
}

export const TurnPanel: React.FC<PanelProps & { onEnd: () => void }> = ({ state, seat, hero, onHero, onStep, onEnd }) => {
  const locks = locksOf(state, hero);
  const [first, second] = [state.lockedToSecondary ? 0 : state.primaryActionsLeft, state.secondaryActionsLeft];
  if (getTotalActionsLeftThisTurn(state) === 0) {
    const able = [hero, ...seat.characterIds].find((id) => locksOf(state, id).ability === null);
    const free = [
      ...(able ? [`the ability of ${heroInText(able)}`] : []),
      ...(seat.hand.some((c) => c.eventId) ? ['cards that say “Free to play”'] : []),
    ];
    return (
      <Dock label="All actions are done">
        <HeroRow state={state} seat={seat} hero={hero} onHero={onHero} />
        <p>{free.length ? `You can still use what costs no action: ${andList(free)}.` : 'After the cards the Shadow moves.'}</p>
        <footer className="fotf-foot">
          {able && <button type="button" className="fotf-btn" onClick={() => { if (able !== hero) onHero(able); onStep(firstStep(state, able, 'ability')); }}><Sparkles size={18} aria-hidden="true" /> Ability</button>}
          <button type="button" className="fotf-btn is-go" data-main="" onClick={onEnd}>Go on: draw cards</button>
        </footer>
      </Dock>
    );
  }
  return (
    <Dock label="What your heroes can do">
      <HeroRow state={state} seat={seat} hero={hero} onHero={onHero} />
      <div className="fotf-tiles">
        {TILES.filter((t) => t.id !== 'give' || state.players.length > 1).map(({ id, label, icon }) => (
          <button key={id} type="button" disabled={locks[id] !== null} data-glow={(id === 'free' && locks.free === null) || undefined} onClick={() => onStep(firstStep(state, hero, id))}>
            {icon}<b>{label}</b><small>{locks[id] ?? (id === 'ability' ? 'Free, once a turn' : id === 'free' ? '1 Hope' : '')}</small>
          </button>
        ))}
        <button type="button" className="is-end" onClick={onEnd}><MoonStar size={18} /><b>End turn</b><small>{first > 0 && second > 0 ? `${first} + ${second}` : first + second} left</small></button>
      </div>
    </Dock>
  );
};

/** Which way a battle die falls here, out of its six sides. */
function battleOdds(state: FateGameState, hero: CharacterId): string {
  const at = state.characters[hero].location;
  const { hasHaven } = state.locations[at];
  const costs = 2 + Number(!hasHaven) + Number(getNazgulCountInRegion(state, LOCATIONS[at].region) > 0 && hero !== 'eowyn');
  return `Each die beats an enemy 4 times out of 6. ${costs} times out of 6 it costs us troops.`;
}

const NOTES: Partial<Record<CharacterId, string>> = {
  legolas: 'Legolas also gets 1 Cloak.', arwen: 'In an Elven Haven Arwen gets 1 more.', galadriel: 'In Lothlórien and Rivendell Galadriel also gets 1 Ring.', elrond: 'In Rivendell, with less than 10 Hope, Elrond also wins 1 Hope.',
};

/** Why so many dice search for Frodo and Sam there. */
function whoSearches(state: FateGameState, to: LocationId | null): string {
  if (!to) return 'Each enemy there, each Nazgûl in the region, and the Eye bring 1 search die. A bad die costs 1 Hope.';
  const { region } = LOCATIONS[to];
  const nazgul = getNazgulCountInRegion(state, region);
  const { shadowTroops } = state.locations[to];
  const seen = [...(shadowTroops ? [enemies(shadowTroops)] : []), ...(nazgul ? [`${nazgul} Nazgûl`] : []), ...(state.eyeRegion === region ? ['the Eye'] : [])];
  const havenNote = state.locations[to].hasHaven ? ' (In a Haven, the Eye cannot hurt them.)' : '';
  return seen.length ? `${capital(andList(seen))} ${seen.length > 1 || shadowTroops > 1 || nazgul > 1 ? 'look' : 'looks'} for them there. A bad die costs 1 Hope.${havenNote}` : 'No enemy, no Nazgûl and no Eye there: nobody looks for them.';
}

export const StepPanel: React.FC<PanelProps & { step: Step }> = ({ state, seat, hero, step, onHero, onStep, onAct }) => {
  const at = state.characters[hero].location;
  const here = state.locations[at];
  const place = placeInText(at);
  const back = () => onStep(null);
  const label = questionOf(state, hero, step);

  if (step.kind === 'travel' || step.kind === 'aim') {
    const tags = tagsOf(state, hero, step);
    const { to } = step;
    const targets = targetsOf(state, hero, step);
    const travel = step.kind === 'travel' ? step : null;
    const searched = travel?.to && isFrodo(hero) ? getFrodoSearchDiceCount(state, travel.to) : 0;
    const cloaks = Math.min(seat.tokens.cloak, searched);
    const most = Math.min(hero === 'aragorn' || hero === 'eomer' ? 3 : 2, here.friendlyTroops);
    const along = travel !== null && hero !== 'merry-pippin' && state.characters['merry-pippin']?.location === at;
    const choices = travel ? [most > 0, isFrodo(hero) && cloaks > 0, along].filter(Boolean).length : 0;
    const go = () => {
      if (!to) return;
      if (travel) onAct({ type: 'TRAVEL', characterId: hero, destination: to, bringTroops: travel.troops, cloaksToSpend: Math.min(travel.cloaks, cloaks), ...(travel.along && { bringCompanionId: 'merry-pippin' as const }) });
      else if (step.kind === 'aim' && step.card) onAct({ type: 'PLAY_EVENT', playerIndex: seat.index, cardUid: step.card.uid, targetLocation: to, targetCharacterId: hero });
      else onAct({ type: 'USE_CHARACTER_ABILITY', characterId: hero, targetLocation: to });
    };
    const big = !to ? 'Choose a place' : travel ? `Travel to ${placeInText(to)}${isFrodo(hero) ? ` (${tags[to]?.text})` : ''}`
      : (step.kind === 'aim' && step.card ? eventVerb[step.card.eventId!] : targetVerb[hero])?.(placeInText(to), heroInText(hero)) ?? 'Go on';
    return (
      <Dock label={label} kind={step.kind}>
        {step.kind === 'aim' && step.card?.eventId === 'eagles-of-the-misty-mountains' && <HeroRow state={state} seat={seat} hero={hero} onHero={onHero} />}
        <div className="fotf-options" role="group" aria-label="Places">
          {targets.map((id) => (
            <button key={id} type="button" aria-pressed={id === to} onClick={() => onStep({ ...step, to: id })}>{LOCATIONS[id].name}{tags[id] && <small data-tone={tags[id].tone}>{tags[id].text}</small>}</button>
          ))}
        </div>
        {travel && (
          <div className="fotf-steppers">
            {most > 0 && <Stepper label="Troops that come along" value={travel.troops} max={most} onChange={(n) => onStep({ ...travel, troops: n })} />}
            {isFrodo(hero) && cloaks > 0 && <Stepper label="Cloaks to hide them" value={Math.min(travel.cloaks, cloaks)} max={cloaks} onChange={(n) => onStep({ ...travel, cloaks: n })} />}
            {along && (
              <label className="fotf-switch"><input type="checkbox" checked={travel.along} onChange={(e) => onStep({ ...travel, along: e.target.checked })} /> Merry and Pippin come along</label>
            )}
            {here.hasHaven && most > 0 && travel.troops === here.friendlyTroops && <p>Then no troops stay to guard {place}.</p>}
          </div>
        )}
        {travel && isFrodo(hero) && choices < 2 && <p>{whoSearches(state, to)}</p>}
        {step.kind === 'aim' && !step.card && <p>{CHARACTERS[hero].abilitySummary} It costs no action.</p>}
        {step.kind === 'aim' && step.card && step.card.eventId !== 'eagles-of-the-misty-mountains' && <p>{EVENT_CARDS[step.card.eventId!].description}</p>}
        <Foot label={big} off={!to} onGo={go} onBack={back} />
      </Dock>
    );
  }

  if (step.kind === 'collect') {
    const card = seat.hand.find((c) => c.uid === step.card);
    const bonus = card?.region === LOCATIONS[at].region;
    return (
      <Dock label={label} kind="collect">
        <div className="fotf-symbol-picks">
          {SYMBOLS.map((s) => (
            <button key={s} type="button" onClick={() => onAct({ type: 'PREPARE', characterId: hero, chosenSymbol: s })}><img src={FOTF_ASSETS.tokens[s]} alt="" />+1 {SYMBOL_META[s].label}</button>
          ))}
        </div>
        <p>{card ? `${card.title} gives ${symbolsInText(countOf(card.symbols))}${bonus ? `, and 1 ${SYMBOL_META[card.symbols[0]].label} more, because it belongs to this region` : ''}.`
          : seat.hand.some((c) => c.kind === 'region') ? 'Or tap a card below and trade it for its symbols.' : 'You have no card to trade.'} {NOTES[hero]}</p>
        <Foot label={card ? `Trade ${card.title}` : 'Trade a card'} off={!card} onGo={() => card && onAct({ type: 'PREPARE', characterId: hero, cardUid: card.uid })} onBack={back} />
      </Dock>
    );
  }

  if (step.kind === 'give') {
    const card = seat.hand.find((c) => c.uid === step.card);
    const partners = sharePartners(state, hero);
    const partner = partners.find((p) => p.index === step.seat) ?? partners[0];
    return (
      <Dock label={label} kind="give">
        {partners.length > 1 && (
          <div className="fotf-options" role="group" aria-label="To whom">
            {partners.map((p) => <button key={p.index} type="button" aria-pressed={p === partner} onClick={() => onStep({ ...step, seat: p.index })}>{p.name}</button>)}
          </div>
        )}
        {partner && <p>{card ? `${partner.name} can use it to pay for quests, or trade it in a Haven.` : `Tap the card below that ${partner.name} should have.`}</p>}
        {partner && <p>{partner.name} has {symbolsInText(partner.tokens) || 'no symbols'}, and {partner.hand.length} {partner.hand.length === 1 ? 'card' : 'cards'}.</p>}
        <Foot label={card && partner ? `Give ${card.title} to ${partner.name}` : 'Choose a card'} off={!card || !partner} onBack={back}
          onGo={() => card && partner && onAct({ type: 'SHARE_CARD', fromPlayerIndex: seat.index, toPlayerIndex: partner.index, cardUid: card.uid, characterId: hero })} />
      </Dock>
    );
  }

  if (step.kind === 'fight') {
    return (
      <Dock label={label} kind="fight">
        <div className="fotf-options" role="group" aria-label="Dice">
          {Array.from({ length: Math.min(3, here.friendlyTroops) }, (_, i) => <button key={i} type="button" aria-pressed={step.dice === i + 1} onClick={() => onStep({ kind: 'fight', dice: i + 1 })}>{dice(i + 1)}</button>)}
        </div>
        <p>{troops(here.friendlyTroops)} of ours against {enemies(here.shadowTroops)}. {battleOdds(state, hero)}</p>
        <Foot label={`Attack with ${dice(step.dice)}`} onGo={() => onAct({ type: 'ATTACK', characterId: hero, diceCount: step.dice })} onBack={back} />
      </Dock>
    );
  }

  const more = hero === 'gimli' && here.friendlyFaction === 'dwarf' ? 1 : 0;
  const used = [...state.playerDiscard].reverse().find((c) => c.kind === 'region');
  const { image, text, deed, action }: { image: string; text: string; deed: string; action: FateAction } = step.kind === 'troops'
    ? {
      image: getFactionMiniAsset(here.friendlyFaction),
      text: here.hasHaven ? `They come to ${place}, and guard it against the enemy.` : `Outside a Haven only ${1 + more} can come, and it costs 1 Valor. You have ${seat.tokens.valor}.`,
      deed: here.hasHaven ? `Call ${troops(2 + more)} to ${place}` : `Pay 1 Valor for ${troops(1 + more)}`, action: { type: 'MUSTER', characterId: hero, spendValorToken: !here.hasHaven },
    }
    : step.kind === 'free'
      ? {
        image: FOTF_ASSETS.minis.haven,
        text: `${capital(place)} becomes a Haven, and you all win 1 Hope.${here.friendlyTroops ? '' : ' No troops of ours are here, so it costs 1 Valor.'}`,
        deed: `Free ${place}`, action: { type: 'CAPTURE', characterId: hero },
      }
      : {
        image: FOTF_ASSETS.portraits[hero],
        text: `${CHARACTERS[hero].abilitySummary}${hero === 'elrond' && used ? ` That is ${used.title}.` : ''} It costs no action.`,
        deed: hero === 'galadriel' ? 'Look into the Mirror' : isFrodo(hero) ? 'Get 1 Cloak' : 'Use it now', action: { type: 'USE_CHARACTER_ABILITY', characterId: hero },
      };
  return (
    <Dock label={label} kind={step.kind}>
      <div className="fotf-with-card"><img src={image} alt="" /><p>{text}</p></div>
      <Foot label={deed} onGo={() => onAct(action)} onBack={back} />
    </Dock>
  );
};

export const DrawPanel: React.FC<{ state: FateGameState; onAct: (action: FateAction) => void }> = ({ state, onAct }) => {
  const deck = state.playerDeck.length;
  const low = deck <= state.players.length * 2;
  return (
    <Dock label="Draw your cards" kind="draw">
      <div className="fotf-with-card">
        <img src={FOTF_ASSETS.cardBack} alt="" />
        <p>{deck < 2 ? 'There are not enough cards left. Whoever has to draw now loses the game for everybody.' : 'Cards bring symbols, or something special to play. The Skies Darken lies among them, too.'}</p>
      </div>
      <Foot label={deck < 2 ? 'Draw the last card' : low ? `Draw 2 of the last ${deck} cards` : `Draw 2 cards (${deck} left)`} onGo={() => onAct({ type: 'DRAW_PLAYER_CARDS' })} />
    </Dock>
  );
};

export const ShadowPanel: React.FC<{ state: FateGameState; onAct: (action: FateAction) => void }> = ({ state, onAct }) => {
  const march = getNextShadowBanner(state) === 'march';
  const left = state.shadowCardsRemainingToDraw;
  return (
    <Dock label="The Shadow moves" kind="shadow">
      <div className="fotf-with-card" data-march={march || undefined}>
        <img src={FOTF_ASSETS.cardBack} alt="" />
        <p><b>Next: {march ? 'enemies march' : 'new enemies'}</b> {march ? 'Those at the place on the card go along its red arrow, and fight our troops there. If nobody is there, new ones come.' : 'They come to the place on the card, and a Nazgûl may fly toward Frodo.'}</p>
      </div>
      <Foot label={left === 1 ? 'Turn over the last Shadow card' : `Turn over a Shadow card (${left} left)`} onGo={() => onAct({ type: 'DRAW_NEXT_SHADOW_CARD' })} />
    </Dock>
  );
};

export const DiscardPanel: React.FC<{ seat: PlayerSeat; picked: string | null; onAct: (action: FateAction) => void }> = ({ seat, picked, onAct }) => {
  const card = seat.hand.find((c) => c.uid === picked);
  return (
    <Dock label="Put cards away" kind="discard">
      <p>{card ? (card.eventId ? EVENT_CARDS[card.eventId].description : `It would pay ${symbolsInText(countOf(card.symbols))}.`) : 'Tap a card below. Keep those whose symbols your quests need.'}</p>
      <Foot label={card ? `Put ${card.title} away` : 'Choose a card'} off={!card} onGo={() => card && onAct({ type: 'DISCARD_HAND_CARD', playerIndex: seat.index, cardUid: card.uid })} />
    </Dock>
  );
};

export const MirrorPanel: React.FC<{ state: FateGameState; order: readonly string[]; onOrder: (uids: string[]) => void; onAct: (action: FateAction) => void }> = ({ state, order, onOrder, onAct }) => {
  const cards = order.map((uid) => state.shadowDeck.find((c) => c.uid === uid)!);
  const move = (from: number, to: number) => {
    const next = [...order];
    [next[from], next[to]] = [next[to], next[from]];
    onOrder(next);
  };
  return (
    <Dock label="Sort the next Shadow cards" kind="mirror">
      <ol className="fotf-mirror">
        {cards.map((card, i) => {
          // The back of the card after it decides what a card does.
          const after = cards[i + 1];
          return (
            <li key={card.uid}>
              <b>{i + 1}</b>
              <p>{after ? shadowCardText(state, card, after.backBanner === 'march') : `${shadowCardText(state, card, false).slice(0, -1)}, or they march: the card after it decides.`}</p>
              <button type="button" aria-label={`Earlier: ${card.title}`} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={19} /></button>
              <button type="button" aria-label={`Later: ${card.title}`} disabled={i === cards.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={19} /></button>
            </li>
          );
        })}
      </ol>
      <Foot label="In this order" onGo={() => onAct({ type: 'REORDER_SHADOW_TOP', orderedUids: [...order] })} />
    </Dock>
  );
};

/** The news of the Shadow, one card after the other, on every device. */
export const NewsPanel: React.FC<{ news: StoryEvent; told: boolean; next: { label: string; off: boolean; onGo: () => void } | null }> = ({ news, told, next }) => {
  const card = news.kind === 'card' ? news : null;
  const bad = news.kind === 'card' || news.kind === 'darken' || news.kind === 'fallen' || (news.kind === 'search' && news.search.hopeLost > 0);
  const image = { card: '', darken: FOTF_ASSETS.minis.eye, fallen: FOTF_ASSETS.minis.stronghold, freed: FOTF_ASSETS.minis.haven, quest: FOTF_ASSETS.minis.hopeStar, battle: FOTF_ASSETS.tokens.valor, search: FOTF_ASSETS.minis.eye }[news.kind];
  return (
    <Dock label="What is happening" kind="news">
      <div className="fotf-with-card" data-bad={bad || undefined}>
        {card ? (
          <span className="fotf-turned" key={news.id}><img src={FOTF_ASSETS.cardBack} alt="" /><span><img src={card.march ? FOTF_ASSETS.minis.shadow : FOTF_ASSETS.minis.stronghold} alt="" />{card.march ? 'Enemies march' : 'New enemies'}</span></span>
        ) : <img src={image} alt="" />}
        <p>{card && <b>{card.title}</b>} <span data-told={told || undefined}>{capital(newsInText(news))}</span></p>
      </div>
      {next && <Foot label={next.label} off={next.off} onGo={next.onGo} />}
    </Dock>
  );
};

/** Somebody else plays: what they did so far in this turn, the newest first. */
export const WatchPanel: React.FC<{ title: string; lines: readonly { id: string; text: string }[]; children?: React.ReactNode }> = ({ title, lines, children }) => (
  <Dock label={title} kind="watch">
    {children}
    <h2>{title}</h2>
    <ol className="fotf-lines">{lines.length ? lines.map((l) => <li key={l.id}>{l.text}</li>) : <li>Nothing yet.</li>}</ol>
  </Dock>
);
