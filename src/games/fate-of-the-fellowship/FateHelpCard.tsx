import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import { CHARACTER_IDS, CHARACTERS, LOCATIONS, OBJECTIVES, REGIONS, SYMBOL_META } from './data';
import { getFrodoSearchDiceCount, getNazgulCountInRegion } from './engine';
import { BATTLE_FACES, SEARCH_FACES } from './dice';
import { CardSymbols, SYMBOLS } from './FateHand';
import { andList, capital, cardText, dice, enemies, heroInText, placeInText, questText, questWon, regionInText, troops } from './tell';
import type { BattleDieFace, CharacterId, FateGameState, LocationId, ObjectiveId, PlayerCard, SearchDieFace } from './types';

/** Something on the table that somebody wants to know more about. */
export type Look =
  | { kind: 'place'; id: LocationId }
  | { kind: 'hero'; id: CharacterId }
  | { kind: 'quest'; id: ObjectiveId }
  | { kind: 'card'; card: PlayerCard };

/** What the open page can do right now. A reason says why it cannot. */
export interface LookDeed { label: string; lock?: string | null; onGo: () => void }

const Page: React.FC<{ title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }> = ({ title, wide, onClose, children }) => (
  <div className="tc-theme" data-theme="burgundy">
    <TableDialog label={title} onDismiss={onClose} maxWidth={wide ? 760 : 460} className="bgh-dialog tc-dialog fotf-sheet">
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      <div className="fotf-page">{children}</div>
    </TableDialog>
  </div>
);

const Row: React.FC<{ image?: string; children: React.ReactNode }> = ({ image, children }) => (
  <li>{image && <img src={image} alt="" />}<span>{children}</span></li>
);

const Place: React.FC<{ id: LocationId; state: FateGameState; onLook: (look: Look) => void }> = ({ id, state, onLook }) => {
  const { region, connections, battleLineNext, flavor } = LOCATIONS[id];
  const { hasHaven, hasShadowStronghold, friendlyTroops, friendlyFaction, shadowTroops } = state.locations[id];
  const nazgul = getNazgulCountInRegion(state, region);
  const searched = getFrodoSearchDiceCount(state, id);
  const why = [...(shadowTroops ? [enemies(shadowTroops)] : []), ...(nazgul ? [`${nazgul} Nazgûl in the region`] : []), ...(state.eyeRegion === region ? ['the Eye'] : [])];
  const quests = state.objectives.filter((o) => !o.completed && OBJECTIVES[o.id].location === id);
  const heroes = state.activeCharacterOrder.filter((h) => state.characters[h].location === id);
  return (
    <>
      <p className="fotf-flavor">{capital(regionInText(region))}. {flavor}</p>
      <ul className="fotf-legend">
        {hasHaven && <Row image={FOTF_ASSETS.minis.haven}><b>A Haven.</b> Here heroes collect symbols and call troops. With enemies and none of our troops in it, it falls.</Row>}
        {hasShadowStronghold && <Row image={FOTF_ASSETS.minis.stronghold}><b>An enemy stronghold.</b> Beat every enemy here, and a hero can free it: then it is a Haven, and you win 1 Hope.</Row>}
        {friendlyTroops > 0 && <Row image={getFactionMiniAsset(friendlyFaction)}><b>{troops(friendlyTroops)}</b> of ours.</Row>}
        {shadowTroops > 0 && <Row image={FOTF_ASSETS.minis.shadow}><b>{enemies(shadowTroops)}.</b>{battleLineNext && ` From here they march to ${placeInText(battleLineNext)}.`}</Row>}
        {shadowTroops === 0 && battleLineNext && <Row image={FOTF_ASSETS.minis.shadow}>Enemies here would march to {placeInText(battleLineNext)}.</Row>}
        <Row image={FOTF_ASSETS.minis.eye}>{searched ? <><b>{dice(searched)}</b> would search for Frodo and Sam here: {andList(why)}.</> : <><b>Safe</b> for Frodo and Sam: no enemy, no Nazgûl and no Eye here.</>}</Row>
        {quests.map((o) => <Row key={o.id} image={FOTF_ASSETS.minis.hopeStar}><b>{OBJECTIVES[o.id].title}.</b> {questText(OBJECTIVES[o.id])}</Row>)}
      </ul>
      {heroes.length > 0 && (
        <div className="fotf-links">{heroes.map((h) => <button key={h} type="button" onClick={() => onLook({ kind: 'hero', id: h })}><img src={FOTF_ASSETS.portraits[h]} alt="" />{CHARACTERS[h].name}</button>)}</div>
      )}
      <p>Roads to {andList(connections.map(placeInText))}.</p>
    </>
  );
};

const Hero: React.FC<{ id: CharacterId; state: FateGameState; me: number | null; onLook: (look: Look) => void }> = ({ id, state, me, onLook }) => {
  const { title, abilityName, abilitySummary, passiveSummary } = CHARACTERS[id];
  const { ownerPlayerIndex, location, abilityUsedThisTurn } = state.characters[id];
  const owner = state.players[ownerPlayerIndex];
  return (
    <>
      <div className="fotf-portrait">
        <img src={FOTF_ASSETS.portraits[id]} alt="" />
        <div>
          <p className="fotf-flavor">{title}</p>
          <p><b>{abilityName}{abilityUsedThisTurn && ' (used this turn)'}</b><br />{abilitySummary}</p>
          <p>{passiveSummary}</p>
        </div>
      </div>
      <p>{owner.index === me ? `You lead ${heroInText(id)}.` : `${owner.name} leads ${heroInText(id)}.`}</p>
      <div className="fotf-links"><button type="button" onClick={() => onLook({ kind: 'place', id: location })}>At {placeInText(location)}</button></div>
    </>
  );
};

export const FateHelpCard: React.FC<{
  look: Look; state: FateGameState; me: number | null; deeds: readonly LookDeed[]; onLook: (look: Look) => void; onClose: () => void;
}> = ({ look, state, me, deeds, onLook, onClose }) => {
  const title = look.kind === 'place' ? LOCATIONS[look.id].name : look.kind === 'hero' ? CHARACTERS[look.id].name : look.kind === 'quest' ? OBJECTIVES[look.id].title : look.card.title;
  const quest = look.kind === 'quest' ? OBJECTIVES[look.id] : null;
  return (
    <Page title={title} onClose={onClose}>
      {look.kind === 'place' && <Place id={look.id} state={state} onLook={onLook} />}
      {look.kind === 'hero' && <Hero id={look.id} state={state} me={me} onLook={onLook} />}
      {quest && (
        <>
          <p className="fotf-flavor">{quest.flavor}</p>
          <p>{questText(quest)} It takes 1 action.</p>
          <p>{quest.isFinal ? 'That wins the game.' : `You win ${questWon(quest)}.`}</p>
          <div className="fotf-links"><button type="button" onClick={() => onLook({ kind: 'place', id: quest.location })}>{capital(placeInText(quest.location))}</button></div>
        </>
      )}
      {look.kind === 'card' && (
        <>
          {look.card.kind === 'region' && <CardSymbols card={look.card} />}
          <p>{cardText(look.card)}</p>
        </>
      )}
      {deeds.length > 0 && (
        <div className="fotf-deeds">
          {deeds.map(({ label, lock, onGo }) => (
            <React.Fragment key={label}>
              {lock && <p>{lock}</p>}
              <button type="button" className="fotf-btn is-go" disabled={Boolean(lock)} onClick={onGo}>{label}</button>
            </React.Fragment>
          ))}
        </div>
      )}
    </Page>
  );
};

/** All the rules, for whoever wants to know them before or during a match. */
export const FateRules: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Page title="All the rules" wide onClose={onClose}>
    <h3>How you win, and how you lose</h3>
    <p>You all play together against the Shadow. Finish every quest with a star, then bring Frodo and Sam to Mount Doom and pay 2 Rings and 1 Cloak: the Ring is destroyed, and you have won.</p>
    <p>You lose when Hope is at 0, or when somebody has to draw a card and the deck is empty.</p>

    <h3>Your turn</h3>
    <ul>
      <li>One of your heroes takes up to 4 actions, then another one of yours takes 1. As soon as the second one starts, the first one is done.</li>
      <li>Every hero also has an ability that is free, once in each turn. Cards that say “Free to play” cost no action either.</li>
      <li>Then you draw 2 cards. More than 7 in your hand are too many: you put the others away.</li>
      <li>Then the Shadow moves: you turn over 2 to 4 Shadow cards.</li>
    </ul>

    <h3>What a hero can do for 1 action</h3>
    <ul>
      <li><b>Travel</b> along a road to the next place, with up to 2 troops from here. Aragorn and Éomer lead up to 3.</li>
      <li><b>Collect</b> in a Haven: take 1 symbol of your choice, or trade a card for its symbols. You get 1 more if the Haven is in the region of the card.</li>
      <li><b>Call troops:</b> 2 come to a Haven. Anywhere else 1 comes, and that costs 1 Valor.</li>
      <li><b>Fight</b> with one die for each of our troops at the place, up to 3.</li>
      <li><b>Free a stronghold</b> with no enemy left in it. It takes one of our troops there, or 1 Valor. The place is a Haven from then on, and you win 1 Hope.</li>
      <li><b>Give a card</b> to somebody whose hero is at the same place. For Gandalf the same region is close enough.</li>
      <li><b>Finish a quest</b> at its place. Your symbols pay for it, and cards from your hand pay what is missing. The winnings go to you, and the Hope to everybody.</li>
    </ul>

    <h3>When Frodo and Sam travel</h3>
    <p>Dice search for them where they arrive: 1 for each enemy at the place, 1 for each Nazgûl in the region, and 1 if the Eye looks there. Each Cloak you pay takes one away. A Ring, or Sam once in a turn, rolls a die again. Frodo can also put on the Ring: that costs 1 Hope, and then no die can hurt him.</p>
    <ul className="fotf-legend">{(Object.keys(SEARCH_FACES) as SearchDieFace[]).map((f) => <Row key={f} image={SEARCH_FACES[f].image}><b>{SEARCH_FACES[f].sides} of 6 sides:</b> {SEARCH_FACES[f].rule}</Row>)}</ul>

    <h3>In a battle</h3>
    <p>1 Valor is one more hit, and 1 Ring rolls a die again.</p>
    <ul className="fotf-legend">{(Object.keys(BATTLE_FACES) as BattleDieFace[]).map((f) => <Row key={f} image={BATTLE_FACES[f].image}><b>{BATTLE_FACES[f].sides} of 6 sides:</b> {BATTLE_FACES[f].rule}</Row>)}</ul>

    <h3>The Shadow cards</h3>
    <p>The back of the next card shows what comes. <b>Enemies march:</b> they go one place along the red arrow and fight our troops there, one for one. If nobody is there to march, new ones come. <b>New enemies:</b> they come to the place on the card, and often a Nazgûl flies one region toward Frodo. Some cards also turn the Eye to their region.</p>
    <p>A Haven with enemies and none of our troops falls: 2 Hope lost, and it is an enemy stronghold until somebody frees it.</p>
    <p><b>The Skies Darken</b> lies among your own cards, 4 to 6 times. The Eye and a Nazgûl go to one region, 2 enemies come, and if Frodo and Sam are in that region you lose 1 Hope. The Shadow gets faster, and the Shadow cards that were used come back on top.</p>

    <h3>The symbols</h3>
    <ul className="fotf-legend">{SYMBOLS.map((s) => <Row key={s} image={FOTF_ASSETS.tokens[s]}><b>{SYMBOL_META[s].label}.</b> {SYMBOL_META[s].desc}</Row>)}</ul>

    <h3>The heroes</h3>
    <ul className="fotf-legend is-heroes">{CHARACTER_IDS.map((h) => <Row key={h} image={FOTF_ASSETS.portraits[h]}><b>{CHARACTERS[h].name}.</b> {CHARACTERS[h].abilitySummary} {CHARACTERS[h].passiveSummary} Starts at {placeInText(CHARACTERS[h].startLocation)}.</Row>)}</ul>
  </Page>
);
