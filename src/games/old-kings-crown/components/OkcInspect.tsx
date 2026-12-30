import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { ALL_KINGDOM_CARDS, ARCHETYPE_NAMES, COMMAND_WORDS, FACTIONS, HQ_CARDS, LOCATIONS, SEASON_WORDS, TACTICS, TRAIT_WORDS, wordsIn } from '../data';
import { powerFor, powersOf, whyNot } from '../powers';
import { getEffectiveCardDef } from '../rules';
import type { LocationId, OkcPlayerState, OkcState } from '../types';
import { cardImage, CardNumbers, hqImage, kingdomImage, TOKENS, tacticImage, type InspectTarget } from './OkcBits';
import { kingdomKicker } from './OkcRoad';

/** A card in large, with every word on it explained, and what its owner can do with it now. */
export const OkcInspect: React.FC<{
  target: InspectTarget;
  state: OkcState;
  me: OkcPlayerState | null;
  onUse: (power: string) => void;
  onClose: () => void;
}> = ({ target, state, me, onUse, onClose }) => {
  const page = pageOf(target);
  const powers = !me ? []
    : target.kind === 'card' ? powersOf(state, me).filter((id) => target.card.uid && id.endsWith(`:${target.card.uid}`))
    : target.kind === 'favour' ? (target.people === me.faction ? ['favour'] : [])
    : powersOf(state, me).filter((id) => id === `${target.kind}:${target.id}`);
  return (
    <TableDialog label={page.title} onDismiss={onClose} maxWidth={760} className="bgh-dialog tc-dialog okc-inspect">
      <header>
        <h2>{page.title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${page.title}`}><X size={22} /></button>
      </header>
      <div data-shape={page.shape}>
        <img src={page.image} alt="" />
        <div>
          {page.kicker && <p className="okc-kicker">{page.kicker}</p>}
          {page.numbers}
          {page.text && <p>{page.text}</p>}
          {page.words.length > 0 && (
            <dl>{page.words.map(({ word, text }) => <div key={word}><dt>{word}</dt><dd>{text}</dd></div>)}</dl>
          )}
          {target.note && <p className="okc-note">{target.note}</p>}
          {powers.map((id) => {
            const why = whyNot(state, me!, id);
            const { name } = powerFor(state, me!, id)!;
            return why === null
              ? <button key={id} type="button" className="okc-use" onClick={() => { onClose(); onUse(id); }}>Use {name}</button>
              : <p key={id} className="okc-why">{name}: {why}</p>;
          })}
        </div>
      </div>
    </TableDialog>
  );
};

interface Page { title: string; image: string; shape: 'wide' | 'tall'; kicker?: string; numbers?: React.ReactNode; text?: string; words: { word: string; text: string }[] }

function pageOf(target: InspectTarget): Page {
  switch (target.kind) {
    case 'card': {
      const def = getEffectiveCardDef(target.card);
      return {
        title: def.title, image: cardImage(target.card.defId), shape: 'tall', kicker: `Strength ${def.strength} · ${ARCHETYPE_NAMES[def.archetype]}`,
        numbers: <CardNumbers card={target.card} words />, text: def.rulesText,
        words: [
          ...def.commands.map((c) => ({ word: `${COMMAND_WORDS[c].word} (${COMMAND_WORDS[c].when.toLowerCase()})`, text: COMMAND_WORDS[c].text })),
          ...def.traits.map((t) => TRAIT_WORDS[t]),
          ...wordsIn(def.rulesText ?? '').filter(({ word }) => ![...def.commands.map((c) => COMMAND_WORDS[c].word), ...def.traits.map((t) => TRAIT_WORDS[t].word)].includes(word)),
        ],
      };
    }
    case 'kingdom':
      return { title: ALL_KINGDOM_CARDS[target.id].title, image: kingdomImage(target.id), shape: 'wide', kicker: kingdomKicker(target.id), text: ALL_KINGDOM_CARDS[target.id].rulesText, words: wordsIn(ALL_KINGDOM_CARDS[target.id].rulesText) };
    case 'tactic':
      return {
        title: TACTICS[target.id].title, image: tacticImage(target.id), shape: 'wide', text: TACTICS[target.id].rulesText, words: wordsIn(TACTICS[target.id].rulesText),
        kicker: `Tactic of ${FACTIONS[TACTICS[target.id].faction].name} · ${SEASON_WORDS[TACTICS[target.id].season]}`,
      };
    case 'hq':
      return {
        title: HQ_CARDS[target.id].title, image: hqImage(target.id), shape: 'tall', text: HQ_CARDS[target.id].rulesText, words: wordsIn(HQ_CARDS[target.id].rulesText),
        kicker: `Headquarters of ${FACTIONS[HQ_CARDS[target.id].faction].name} · ${SEASON_WORDS[HQ_CARDS[target.id].season]}`,
      };
    case 'favour': {
      const people = FACTIONS[target.people];
      return {
        title: people.favourTitle, image: TOKENS.kingdomsFavour, shape: 'wide', kicker: `The Kingdom’s Favour of ${people.name} · ${SEASON_WORDS[people.favourSeason]}`, text: people.favourText,
        words: [...wordsIn(people.favourText), { word: 'The Kingdom’s Favour', text: 'Whoever takes the Harvest Field gets it, for three uses. Each people does something else with it. When it is used up, or somebody else wins there, it moves on.' }],
      };
    }
  }
}

/** What a place gives, for a tap on the map. */
export const OkcPlace: React.FC<{ place: LocationId; onClose: () => void }> = ({ place, onClose }) => {
  const { name, rewardText } = LOCATIONS[place];
  return (
    <TableDialog label={name} onDismiss={onClose} maxWidth={460} className="bgh-dialog tc-dialog">
      <header>
        <h2>{name}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${name}`}><X size={22} /></button>
      </header>
      <div className="tc-ask">
        <p>Whoever wins the battle in this region takes one of its two places. This one gives {rewardText}</p>
        <p>If your own Herald stands here, you get 1 Influence more.</p>
      </div>
      <footer><button type="button" className="is-go" onClick={onClose}>Back to the map</button></footer>
    </TableDialog>
  );
};
