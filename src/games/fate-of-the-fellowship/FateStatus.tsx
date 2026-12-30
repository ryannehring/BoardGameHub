import React from 'react';
import { Hourglass, Users, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { FOTF_ASSETS } from './assets';
import { cardWord, Symbols, SYMBOLS } from './FateHand';
import { questHint } from './choices';
import { CHARACTERS, HAND_LIMIT, LOCATIONS, OBJECTIVES, REGION_ORDER, SYMBOL_META, THREAT_TRACK } from './data';
import { getNextShadowBanner, getThreatRate } from './engine';
import { andList, heroInText, questText, questWon, regionInText } from './tell';
import type { CharacterId, FateGameState, ObjectiveId, PlayerSeat } from './types';

/** How the match stands: a few numbers that are always in sight, and a page with plain words behind each of them. */
export type Page = 'quests' | 'people' | 'hope' | 'shadow';

export const turnsLeft = (state: FateGameState): number => Math.floor(state.playerDeck.length / 2);
const nextText = (state: FateGameState) => (getNextShadowBanner(state) === 'march' ? 'enemies march' : 'new enemies');
const quests = (state: FateGameState) => state.objectives.filter((o) => !OBJECTIVES[o.id].isFinal);

export const FateChips: React.FC<{ state: FateGameState; wide: boolean; onPage: (page: Page) => void }> = ({ state, wide, onPage }) => {
  const turns = turnsLeft(state);
  const cards = getThreatRate(state);
  const done = quests(state).filter((o) => o.completed).length;
  const cardsText = turns > 0 ? `Cards for ${turns} more ${turns === 1 ? 'turn' : 'turns'}` : 'This is the last turn';
  /** Without much room: the number with its picture, and one word below it. */
  const chip = (page: Page, label: string, icon: React.ReactNode, n: React.ReactNode, word: string, text: React.ReactNode, bad = false) => (
    <button type="button" data-bad={bad || undefined} aria-label={label} onClick={() => onPage(page)}>
      {wide ? <>{icon}{text}</> : <><span>{icon}<b key={String(n)}>{n}</b></span><small>{word}</small></>}
    </button>
  );
  return (
    <nav className="fotf-chips" aria-label="How it stands" data-short={!wide || undefined}>
      {chip('hope', `Hope: ${state.hope} of ${state.maxHope}`, <img src={FOTF_ASSETS.minis.hopeStar} alt="" />, state.hope, 'Hope', <>Hope <b key={state.hope}>{state.hope}</b></>, state.hope <= 3)}
      {chip('hope', cardsText, <Hourglass size={16} aria-hidden="true" />, turns > 0 ? turns : 'last', turns > 1 ? 'turns' : 'turn', cardsText, turns <= state.players.length)}
      {chip('quests', `Quests done: ${done} of ${quests(state).length}`, <i className="fotf-star" aria-hidden="true">★</i>, `${done}/${quests(state).length}`, 'quests', <>Quests <b key={done}>{done}/{quests(state).length}</b></>)}
      {chip('shadow', `${cards} Shadow cards after every turn. Next: ${nextText(state)}`, <img src={FOTF_ASSETS.minis.eye} alt="" />, cards, 'Shadow', <><b key={cards}>{cards}</b> Shadow cards a turn. Next: {nextText(state)}</>)}
      {!wide && <button type="button" className="fotf-chip-people" aria-label="Heroes and cards" onClick={() => onPage('people')}><Users size={19} aria-hidden="true" /></button>}
    </nav>
  );
};

/** Every quest: where, what it needs, what it brings, and how near somebody is to it. */
export const QuestList: React.FC<{ state: FateGameState; seat: PlayerSeat | null; onQuest: (id: ObjectiveId) => void }> = ({ state, seat, onQuest }) => (
  <ul className="fotf-quests">
    {state.objectives.map(({ id, completed, doneBy }) => {
      const def = OBJECTIVES[id];
      const hint = !completed && seat && state.status === 'playing' ? questHint(state, seat, id) : null;
      return (
        <li key={id} data-done={completed || undefined}>
          <button type="button" onClick={() => onQuest(id)}>
            <i className="fotf-star" aria-hidden="true">{completed ? '✓' : '★'}</i>
            <span>
              <b>{def.title}</b>
              {completed ? <small>{doneBy ? `Done by ${heroInText(doneBy.hero)}.` : 'Done.'}</small> : (
                <>
                  <small>{questText(def)}{!def.isFinal && ` You win ${questWon(def)}.`}</small>
                  {hint && <small data-ready={hint.ready || undefined}>{hint.text}</small>}
                </>
              )}
            </span>
          </button>
        </li>
      );
    })}
  </ul>
);

/** Everybody, with their heroes. All cards lie open: they plan together. */
export const PeopleList: React.FC<{ state: FateGameState; me: number | null; cards?: boolean; onHero: (id: CharacterId) => void }> = ({ state, me, cards = false, onHero }) => (
  <ul className="fotf-people-list">
    {state.players.map((p) => (
      <li key={p.index} data-on={(state.status === 'playing' && p.index === state.activePlayerIndex) || undefined}>
        <h3>{p.index === me ? 'You' : p.name}{p.isAi && !p.standIn ? ' (computer)' : ''}</h3>
        <Symbols seat={p} />
        <div>
          {p.characterIds.map((h) => (
            <button key={h} type="button" onClick={() => onHero(h)}>
              <img src={FOTF_ASSETS.portraits[h]} alt="" />
              <span><b>{CHARACTERS[h].name}</b><small>{LOCATIONS[state.characters[h].location].name}</small></span>
            </button>
          ))}
        </div>
        {cards && <p>{p.hand.length ? <><b>{p.hand.length} of {HAND_LIMIT} cards:</b> {p.hand.map(cardWord).join(', ')}.</> : 'No cards in hand.'}</p>}
      </li>
    ))}
  </ul>
);

const HopePage: React.FC<{ state: FateGameState }> = ({ state }) => {
  const deck = state.playerDeck.length;
  const skies = state.playerDeck.filter((c) => c.kind === 'skies-darken').length;
  return (
    <>
      <h3><img src={FOTF_ASSETS.minis.hopeStar} alt="" /> Hope {state.hope} of {state.maxHope}</h3>
      <p className="fotf-hope-bar" aria-hidden="true">{Array.from({ length: state.maxHope }, (_, i) => <i key={i} data-on={i < state.hope || undefined} />)}</p>
      <p>At 0 the game is lost. A bad search die costs 1 Hope, a Haven that falls costs 2. Quests, freed places and a few cards win some back.</p>
      <h3><Hourglass size={20} aria-hidden="true" /> {turnsLeft(state) > 0 ? `Cards for ${turnsLeft(state)} more ${turnsLeft(state) === 1 ? 'turn' : 'turns'}` : 'This is the last turn'}</h3>
      <p>After your actions you draw 2 cards, and {deck} {deck === 1 ? 'is' : 'are'} left. Whoever has to draw from an empty deck loses the game for everybody.</p>
      <p>{skies ? `The Skies Darken is still in there ${skies === 1 ? 'once' : `${skies} times`}: it brings enemies and makes the Shadow faster.` : 'The Skies Darken is not in there any more.'}</p>
      <h3>What the symbols do</h3>
      <ul className="fotf-legend">{SYMBOLS.map((s) => <li key={s}><img src={FOTF_ASSETS.tokens[s]} alt="" /><span><b>{SYMBOL_META[s].label}</b> {SYMBOL_META[s].desc}</span></li>)}</ul>
    </>
  );
};

const ShadowPage: React.FC<{ state: FateGameState }> = ({ state }) => {
  const nazgul = REGION_ORDER.map((r) => ({ r, n: state.nazgulRegions.filter((x) => x === r).length })).filter((x) => x.n > 0);
  return (
    <>
      <h3><img src={FOTF_ASSETS.cardBack} alt="" /> {getThreatRate(state)} Shadow cards after every turn</h3>
      <p className="fotf-threat">{THREAT_TRACK.map((n, i) => <i key={i} data-on={i === state.threatStep || undefined}>{n}</i>)}</p>
      <p>The Skies Darken moves it one step to the right.</p>
      <h3>Next: {nextText(state)}</h3>
      <p>{getNextShadowBanner(state) === 'march'
        ? 'Enemies march one place along the red arrows and fight our troops there, one for one. If a Haven has no troops left, it falls.'
        : 'New enemies come to the place on the card, and often a Nazgûl flies toward Frodo.'}</p>
      <h3><img src={FOTF_ASSETS.minis.eye} alt="" /> The Eye is in {regionInText(state.eyeRegion)}</h3>
      <p>1 more search die when Frodo and Sam move there.</p>
      <h3><img src={FOTF_ASSETS.minis.nazgul} alt="" /> {state.nazgulRegions.length} Nazgûl</h3>
      <p>{andList(nazgul.map(({ r, n }) => `${n} in ${regionInText(r)}`))}. Each is 1 more search die in its region, and some battle dice are worse there.</p>
    </>
  );
};

const PAGES: readonly { id: Page; label: string }[] = [
  { id: 'quests', label: 'Quests' }, { id: 'people', label: 'Heroes' }, { id: 'hope', label: 'Hope' }, { id: 'shadow', label: 'Shadow' },
];

export const FatePages: React.FC<{
  page: Page; state: FateGameState; me: number | null; seat: PlayerSeat | null;
  onPage: (page: Page) => void; onHero: (id: CharacterId) => void; onQuest: (id: ObjectiveId) => void; onClose: () => void;
}> = ({ page, state, me, seat, onPage, onHero, onQuest, onClose }) => (
  <div className="tc-theme" data-theme="burgundy">
    <TableDialog label={PAGES.find((p) => p.id === page)!.label} onDismiss={onClose} maxWidth={620} className="bgh-dialog tc-dialog fotf-sheet">
      <header>
        <div role="group" aria-label="Pages">{PAGES.map((p) => <button key={p.id} type="button" aria-pressed={p.id === page} onClick={() => onPage(p.id)}>{p.label}</button>)}</div>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${PAGES.find((p) => p.id === page)!.label}`}><X size={22} /></button>
      </header>
      <div className="fotf-page">
        {page === 'quests' ? <QuestList state={state} seat={seat} onQuest={onQuest} />
          : page === 'people' ? <PeopleList state={state} me={me} cards onHero={onHero} />
          : page === 'hope' ? <HopePage state={state} /> : <ShadowPage state={state} />}
      </div>
    </TableDialog>
  </div>
);
