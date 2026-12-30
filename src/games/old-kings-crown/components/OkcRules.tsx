import React, { useState } from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { ALL_KINGDOM_CARDS, ARCHETYPE_NAMES, COMMAND_WORDS, FACTION_CARDS, FACTION_LIST, FACTIONS, HQ_CARDS, MORE_WORDS, SEASON_WORDS, TACTICS, TRAIT_WORDS } from '../data';
import type { FactionId } from '../types';
import { cardImage, CardNumbers, colorOf, hqImage, kingdomImage, tacticImage } from './OkcBits';
import { kingdomKicker } from './OkcRoad';

const YEAR: { title: string; lines: string[] }[] = [
  {
    title: 'The goal',
    lines: [
      'You play four, five or six years. After the last winter, whoever has the most Influence wins the crown.',
      'Equal? Then The Once Crown wins, then whoever holds the Kingdom’s Favour, then whoever comes first in the turn order.',
    ],
  },
  {
    title: 'Spring',
    lines: [
      'The turn order: whoever has the most Influence comes first. You draw cards up to your hand size.',
      'The bids: everybody chooses one hand card in secret. All cards are turned over together. The strongest chooses first; if two are equal, whoever comes first in the turn order.',
      'Take one of the four Kingdom cards, or steal one from a rival: your bid must be stronger than the card that guards it. A Champion can steal any. If you take nothing, your card comes back to your hand.',
      'You can hold two Kingdom cards with a guard on them. For a third one, another has to go, and its guard comes back to your hand.',
      'Then the Great Road moves on: one more card leaves it, two if nobody took one, and new ones come.',
      'The Heralds: in turn order, everybody sets their Herald on a place.',
      'The hidden cards: everybody lays one hand card face down in each region, at the same time.',
      'Supporters and powers: in turn order, everybody sends any number of supporters to the regions, and uses powers that say “in spring”.',
    ],
  },
  {
    title: 'Summer: three battles',
    lines: [
      'Whoever comes last in the turn order decides in which order the regions fight.',
      'The day: the cards in the region are turned over. In turn order, everybody may use powers that say “in a battle”, such as Ambush, Flank and Retreat, or pass.',
      'The night: Deadly cards kill all rival cards in this battle, all at the same moment. A rival Follower kills an Agent. Killed cards are lost, but Resilient ones are only discarded, and Invulnerable ones cannot be killed.',
      'The count: strength of your cards here, plus 1 for each of your supporters here. The highest sum wins, but it has to be more than 0.',
      'A tie: in turn order, the tied players may add one more hand card. Then only the new cards fight, without supporters, with a day and a night of their own. If nobody adds a card, nobody wins.',
      'The winner takes the reward of one of the two places. With their Herald on it, 1 Influence more.',
    ],
  },
  {
    title: 'Autumn',
    lines: [
      'In turn order, everybody may do all of this, in any order.',
      'Send one hand card with votes to a council.',
      'Send one hand card with Lore on a journey: you get its Lore, and the card is lost (a Pathfinder is only discarded).',
      'Buy cards and headquarters of your Site of Power with Lore.',
      'Use Rally, Deploy, the Council of Secrets, the Council of Oaths and every power that says “in autumn”.',
    ],
  },
  {
    title: 'Winter',
    lines: [
      'All cards on the map go to the discard piles. A card with Deploy loses 1 Influence instead and stays.',
      'Supporters on the map are lost. The Heralds come home.',
      'When your deck runs out, your discard pile becomes the new deck, and your hand size is 1 smaller from then on (at least 3).',
      'In the last winter: if you have bought your whole Site of Power, every 2 Lore you have left count 1 Influence.',
    ],
  },
];

const PAGES = [
  { id: 'year', label: 'The rules' },
  { id: 'words', label: 'Words' },
  { id: 'kingdom', label: 'Kingdom cards' },
  { id: 'people', label: 'The four peoples' },
] as const;

/** All the rules, and every card with its picture. */
export const OkcRules: React.FC<{ people?: FactionId; onClose: () => void }> = ({ people: mine = 'nobility', onClose }) => {
  const [page, setPage] = useState<(typeof PAGES)[number]['id']>('year');
  const [people, setPeople] = useState<FactionId>(mine);
  const cards = Object.values(FACTION_CARDS).filter((c) => c.faction === people);
  return (
    <TableDialog label="Rules and all cards" onDismiss={onClose} maxWidth={860} className="bgh-dialog tc-dialog okc-rules">
      <header>
        <h2>Rules and all cards</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label="Close: Rules and all cards"><X size={22} /></button>
      </header>
      <nav aria-label="Pages">{PAGES.map((p) => <button key={p.id} type="button" aria-pressed={p.id === page} onClick={() => setPage(p.id)}>{p.label}</button>)}</nav>

      {page === 'year' && YEAR.map(({ title, lines }) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
      ))}

      {page === 'words' && (
        <dl>
          {[...Object.values(COMMAND_WORDS).map(({ word, when, text }) => ({ word: `${word} (${when.toLowerCase()})`, text })), ...Object.values(TRAIT_WORDS), ...MORE_WORDS].map(({ word, text }) => (
            <div key={word}><dt>{word}</dt><dd>{text}</dd></div>
          ))}
        </dl>
      )}

      {page === 'kingdom' && (
        <ul className="okc-catalog">
          {Object.values(ALL_KINGDOM_CARDS).map((k) => (
            <li key={k.id}>
              <img src={kingdomImage(k.id)} alt="" loading="lazy" />
              <div><strong>{k.title}</strong><small>{k.expansion === 'wild' ? 'Wild card · ' : ''}{kingdomKicker(k.id)}</small><p>{k.rulesText}</p></div>
            </li>
          ))}
        </ul>
      )}

      {page === 'people' && (
        <>
          <nav aria-label="People">{FACTION_LIST.map((f) => <button key={f} type="button" style={colorOf(f)} aria-pressed={f === people} onClick={() => setPeople(f)}>{FACTIONS[f].shortName}</button>)}</nav>
          <p>{FACTIONS[people].tagline}</p>
          <p><b>{FACTIONS[people].favourTitle}</b> (with the Kingdom’s Favour): {FACTIONS[people].favourText}</p>
          <ul className="okc-catalog">
            {Object.values(TACTICS).filter((t) => t.faction === people).map((t) => (
              <li key={t.id}><img src={tacticImage(t.id)} alt="" loading="lazy" /><div><strong>{t.title}</strong><small>Tactic · {SEASON_WORDS[t.season]}</small><p>{t.rulesText}</p></div></li>
            ))}
            {cards.map((c) => (
              <li key={c.id} data-shape="tall">
                <img src={cardImage(c.id)} alt="" loading="lazy" />
                <div>
                  <strong>{c.title}</strong>
                  <small>{c.strength} · {ARCHETYPE_NAMES[c.archetype]}{c.loreCost ? ` · Site of Power, ${c.loreCost} Lore` : ''}</small>
                  <CardNumbers card={{ defId: c.id }} words />
                  <p>{[...c.commands.map((x) => COMMAND_WORDS[x].word), ...c.traits.map((x) => TRAIT_WORDS[x].word)].join(', ')}{c.rulesText ? `${c.commands.length + c.traits.length ? '. ' : ''}${c.rulesText}` : ''}</p>
                </div>
              </li>
            ))}
            {Object.values(HQ_CARDS).filter((h) => h.faction === people).map((h) => (
              <li key={h.id} data-shape="tall"><img src={hqImage(h.id)} alt="" loading="lazy" /><div><strong>{h.title}</strong><small>Headquarters · {h.loreCost} Lore</small><p>{h.rulesText}</p></div></li>
            ))}
          </ul>
        </>
      )}
      <footer><button type="button" className="is-go" onClick={onClose}>Close</button></footer>
    </TableDialog>
  );
};
