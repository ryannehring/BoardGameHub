import React from 'react';
import type { Animal } from '../../hub/partyLobby';
import { BOTC_ASSETS } from './assets';
import { CHARACTERS, SCRIPTS } from './data';
import { FACE, hasPlainWords, plainAbility, plainTip, TEAM_WORDS } from './help';
import type { CharacterId, CharacterTeam, PlayerState, ScriptId } from './types';

/** Everybody sits at the table as an animal. There are as many as there are seats. */
export const ANIMALS: readonly Animal[] = [
  ['🦊', 'Fox'], ['🐻', 'Bear'], ['🐱', 'Cat'], ['🐶', 'Dog'], ['🐰', 'Rabbit'], ['🦉', 'Owl'], ['🐸', 'Frog'], ['🐼', 'Panda'], ['🐯', 'Tiger'], ['🦁', 'Lion'],
  ['🐮', 'Cow'], ['🐷', 'Pig'], ['🐵', 'Monkey'], ['🐔', 'Chicken'], ['🦄', 'Unicorn'], ['🐺', 'Wolf'], ['🐨', 'Koala'], ['🦔', 'Hedgehog'], ['🦝', 'Raccoon'], ['🐧', 'Penguin'],
].map(([emoji, label]) => ({ id: emoji, emoji, label }));

export const animalOf = (p: Pick<PlayerState, 'look' | 'seatIndex'>): string => p.look ?? ANIMALS[p.seatIndex % ANIMALS.length].id;

export const TEAM_TOKEN: Record<CharacterTeam, string> = {
  townsfolk: BOTC_ASSETS.tokens.townsfolk, outsider: BOTC_ASSETS.tokens.outsider, minion: BOTC_ASSETS.tokens.minion,
  demon: BOTC_ASSETS.tokens.demon, traveller: BOTC_ASSETS.tokens.traveller,
};

/** A player as a round token. */
export const Soul: React.FC<{ player: PlayerState; dead?: boolean; name?: React.ReactNode }> = ({ player, dead, name = player.name }) => (
  <span className="ct-soul" data-dead={dead || undefined}>
    <i aria-hidden="true">{animalOf(player)}</i>
    {name !== false && <b>{name}</b>}
  </span>
);

/** A character at a glance: "🔮 Fortune Teller". */
export const Char: React.FC<{ c: CharacterId }> = ({ c }) => (
  <span className="ct-char" data-team={CHARACTERS[c].team}><i aria-hidden="true">{FACE[c]}</i> {CHARACTERS[c].name}</span>
);

/** One character from the list, in plain words, with the official ability text one tap away. */
export const CharacterRow: React.FC<{ c: CharacterId; /** Who says they are this character */ said?: string; children?: React.ReactNode }> = ({ c, said, children }) => (
  <details className="ct-who" data-team={CHARACTERS[c].team}>
    <summary>
      <i aria-hidden="true">{FACE[c]}</i>
      <span><b>{CHARACTERS[c].name}</b><span>{plainAbility(c)}</span>{said && <em>{said}</em>}</span>
    </summary>
    <div>
      {hasPlainWords(c) && <p><b>On the card:</b> {CHARACTERS[c].ability}</p>}
      <p><b>Tip:</b> {plainTip(c)}</p>
      {children}
    </div>
  </details>
);

const TEAMS: readonly CharacterTeam[] = ['townsfolk', 'outsider', 'minion', 'demon'];

/** Everybody who may be in this game. `said` adds who claims to be whom. */
export const CharacterList: React.FC<{ scriptId: ScriptId; guests?: readonly CharacterId[]; said?: (c: CharacterId) => string | undefined; tools?: (c: CharacterId) => React.ReactNode }> = ({
  scriptId, guests = [], said, tools,
}) => (
  <div className="ct-list">
    {TEAMS.map((team) => (
      <section key={team} data-team={team}>
        <h3><img src={TEAM_TOKEN[team]} alt="" /> {TEAM_WORDS[team].many}<small>{TEAM_WORDS[team].text}</small></h3>
        {SCRIPTS[scriptId].characters.filter((x) => x.team === team).map((x) => <CharacterRow key={x.id} c={x.id} said={said?.(x.id)}>{tools?.(x.id)}</CharacterRow>)}
      </section>
    ))}
    {guests.length > 0 && (
      <section data-team="traveller">
        <h3><img src={TEAM_TOKEN.traveller} alt="" /> {TEAM_WORDS.traveller.many}<small>{TEAM_WORDS.traveller.text}</small></h3>
        {guests.map((c) => <CharacterRow key={c} c={c} />)}
      </section>
    )}
  </div>
);

/** The back of every secret card, drawn so that it is sharp at any size: an eye that watches over the town clock. */
export const CardBack: React.FC = () => (
  <svg className="ct-back" viewBox="-100 -100 200 200" aria-hidden="true">
    <defs>
      <linearGradient id="ctBackGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffedb8" /><stop offset=".48" stopColor="#c8923c" /><stop offset="1" stopColor="#74490f" /></linearGradient>
      <radialGradient id="ctBackWine" cy="-.1" r="1"><stop offset="0" stopColor="#5b2036" /><stop offset="1" stopColor="#1d0a18" /></radialGradient>
    </defs>
    <g fill="none" stroke="url(#ctBackGold)" strokeLinecap="round" strokeLinejoin="round">
      <circle r="94" fill="url(#ctBackWine)" strokeWidth="7" />
      <circle r="83" strokeWidth="1.6" />
      <circle r="64" strokeWidth="1.6" />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 ? 'M0-79.5V-69.5' : 'M0-80.5 4.6-73.5 0-66.5-4.6-73.5Z'} fill={i % 3 ? undefined : 'url(#ctBackGold)'} stroke="#dcae5c" strokeWidth={i % 3 ? 3 : 1} transform={`rotate(${i * 30})`} />)}
      {[-56, -28, 0, 28, 56].map((a) => <path key={a} d="M0-37V-49" stroke="#ecc677" strokeWidth="3.4" transform={`rotate(${a})`} />)}
      <path d="M-50 4C-27-28 27-28 50 4 27 36-27 36-50 4Z" fill="#12060f" strokeWidth="4" />
      <circle cy="4" r="19" fill="#8e2f2f" strokeWidth="2.4" />
      <path d="M-24 44C-9 50 9 50 24 44" strokeWidth="3" />
    </g>
    <path d="M4.5-8.5A12.8 12.8 0 1 0 12.6 7.5 10.4 10.4 0 0 1 4.5-8.5Z" fill="#ffe9b0" />
  </svg>
);
