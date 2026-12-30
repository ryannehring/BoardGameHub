import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { listNames } from '../../hub/words';
import { EVENT_CARD_BY_ID } from './cardsData';
import { comesWhen } from './guide';
import { COMPANIONS, MINIONS, REGIONS, REGION_BY_ID } from './mapData';
import { personIn, say, SIDE_NAME, type Reader } from './story';
import type { ActionDie, ActionDieFace, ArmyStack, CompanionId, MinionId, NationId, Side, WotrState } from './types';
import { faceWords, riskWords, stepsToWar, type Play } from './usePlay';
import {
  capital, characterName, COMBAT, companionMoveLimit, count, FACE_NAME, FP_NATIONS, getArmyUnitCount, getShadowEyesInHuntBox, getUnusedDice, nationName, otherSide, placeName, SHADOW_NATIONS,
  strengthOf, unitWord,
} from './wotrEngine';
import { WotrDialog } from './WotrDialog';
import { CardPicture, CharacterCard, Corruption, Counter, DieFace, NationSign, PICTURE, Portrait, Troops } from './WotrPieces';

/* Everything somebody may want to look up: the Fellowship, the nations, both sides, a place, a card. */

type Who = CompanionId | MinionId;

export type Sheet =
  | { kind: 'ring' | 'war' | 'sides' | 'places' | 'log' }
  | { kind: 'card'; cardId: string }
  | { kind: 'who'; who: Who };

interface SheetProps {
  state: WotrState;
  reader: Reader;
  onSheet: (sheet: Sheet) => void;
  onClose: () => void;
}

/** The own side comes first. */
const sidesFor = (reader: Reader): readonly Side[] => (reader === 'shadow' ? ['shadow', 'fp'] : ['fp', 'shadow']);
export const pointsOf = (state: WotrState, side: Side): number => (side === 'fp' ? state.fpMilitaryVp : state.shadowMilitaryVp);
export const POINTS_TO_WIN: Record<Side, number> = { fp: 4, shadow: 10 };

/** "2 × Character": the same faces lie together. */
export function byFace(dice: readonly ActionDie[]): { face: ActionDieFace; dice: ActionDie[] }[] {
  const faces = [...new Set(dice.map((d) => d.face))];
  return faces.map((face) => ({ face, dice: dice.filter((d) => d.face === face) }));
}

/** Where the Fellowship is, as far as anybody knows. */
export function ringWords({ fellowship: f }: WotrState): string {
  if (f.mordorStep !== null) return `In Mordor: ${count(5 - f.mordorStep, 'step')} to Mount Doom.`;
  if (f.revealed) return `Found in ${placeName(f.regionId)}. It has to hide before it can go on.`;
  return `Last seen in ${placeName(f.regionId)}. ${f.progress === 0 ? 'It has not moved since then.' : `It has walked ${count(f.progress, 'step')} since then.`}`;
}

const Faces: React.FC<{ list: readonly Who[]; detail: (who: Who) => string; onWho: (who: Who) => void }> = ({ list, detail, onWho }) => (
  <ul className="wr-people">
    {list.map((who) => (
      <li key={who}><button type="button" onClick={() => onWho(who)}><Portrait who={who} /><span><b>{capital(characterName(who))}</b><small>{detail(who)}</small></span></button></li>
    ))}
  </ul>
);

/** The Ring, who carries it, and who searches for it. */
export const RingSheet: React.FC<SheetProps> = ({ state, onSheet, onClose }) => {
  const { fellowship: f, companions } = state;
  const onWho = (who: Who) => onSheet({ kind: 'who', who });
  const ids = Object.keys(companions) as CompanionId[];
  const away = ids.filter((c) => companions[c].status === 'on_map');
  // Strider and Gandalf the Grey live on under another name.
  const fallen = ids.filter((c) => companions[c].status === 'eliminated' && !(c === 'strider' && companions.aragorn.status !== 'available') && !(c === 'gandalf_grey' && companions.gandalf_white.status !== 'available'));
  const eyes = getShadowEyesInHuntBox(state);
  return (
    <WotrDialog title="The Fellowship" onClose={onClose}>
      <p className="wr-where"><Counter src={PICTURE.fellowship} back={f.revealed} /><span>{ringWords(state)}</span></p>
      <Corruption n={f.corruption} />
      <p className="wr-text is-quiet">With 12 the Shadow wins.</p>
      <h3>With the Ring</h3>
      {f.companions.length > 0
        ? <Faces list={[f.guideId, ...f.companions.filter((c) => c !== f.guideId)]} detail={(who) => `${who === f.guideId ? 'Guides them. ' : ''}Level ${COMPANIONS[who as CompanionId].level}`} onWho={onWho} />
        : <Faces list={['gollum']} detail={() => 'Guides Frodo and Sam. Nobody else is left.'} onWho={onWho} />}
      {away.length > 0 && <><h3>On their own</h3><Faces list={away} detail={(who) => `In ${placeName(companions[who as CompanionId].regionId!)}`} onWho={onWho} /></>}
      {fallen.length > 0 && <p className="wr-text">Fallen: {listNames(fallen.map(characterName))}.</p>}
      <h3>The Hunt</h3>
      <p className="wr-text">{eyes === 0 ? 'No die lies in the Hunt Box.' : `${count(eyes, 'die lies', 'dice lie')} in the Hunt Box.`} {state.phase === 'action_resolution' || f.mordorStep !== null ? riskWords(state) : ''}</p>
      <p className="wr-text is-quiet">{count(state.huntPool.length, 'Hunt tile')} left to draw.</p>
    </WotrDialog>
  );
};

const NationRow: React.FC<{ state: WotrState; nation: NationId }> = ({ state, nation }) => {
  const { active, step } = state.politics[nation];
  const { regular, elite, leader } = state.reserves[nation];
  const left = [...(regular > 0 ? [count(regular, 'Regular')] : []), ...(elite > 0 ? [count(elite, 'Elite')] : []), ...(leader > 0 ? [`${leader} ${unitWord('leader', nation, leader)}`] : [])];
  return (
    <li className={step === 0 ? 'is-war' : ''}>
      <NationSign nation={nation} active={active} />
      <div><b>{capital(nationName(nation))}</b><span>{stepsToWar(state, nation)}</span><small>{left.length > 0 ? `To recruit: ${listNames(left)}` : 'Nobody left to recruit'}</small></div>
      <i aria-hidden="true">{[1, 2, 3].map((n) => <u key={n} className={n <= 3 - step ? 'is-on' : ''} />)}</i>
    </li>
  );
};

/** Which nation is at war, what they can recruit, and who holds what. */
export const WarSheet: React.FC<SheetProps> = ({ state, reader, onClose }) => (
  <WotrDialog title="Nations and points" maxWidth={820} className="wr-war" onClose={onClose}>
    <div className="wr-both">
      {sidesFor(reader).map((side) => {
        const taken = REGIONS.filter((r) => r.vp > 0 && r.nativeSide === otherSide(side) && state.regions[r.id]!.control === side);
        return (
          <section key={side} className={`is-${side}`}>
            <h3><img src={PICTURE.crest[side]} alt="" />{personIn(state, side, reader).name}</h3>
            <p><b>{pointsOf(state, side)} of {POINTS_TO_WIN[side]} points.</b> {taken.length > 0 ? `${taken.map((r) => `${r.name} ${r.vp}`).join(', ')}.` : `No city or stronghold of the ${side === 'fp' ? 'Shadow' : 'Free Peoples'} is taken yet.`}</p>
            <ul className="wr-nations">{(side === 'fp' ? FP_NATIONS : SHADOW_NATIONS).map((nation) => <NationRow key={nation} state={state} nation={nation} />)}</ul>
          </section>
        );
      })}
    </div>
    <p className="wr-text is-quiet">A city is worth 1 point, a stronghold 2. They are counted at the end of a round.</p>
  </WotrDialog>
);

/** Dice, cards, Rings and what lies on the table. */
export const SidesSheet: React.FC<SheetProps> = ({ state, reader, onSheet, onClose }) => (
  <WotrDialog title="Both sides" maxWidth={820} className="wr-war" onClose={onClose}>
    <div className="wr-both">
      {sidesFor(reader).map((side) => {
        const p = state.players[side];
        const dice = getUnusedDice(state, side);
        const rings = state.rings.filter((r) => r.owner === side).length;
        return (
          <section key={side} className={`is-${side}`}>
            <h3><img src={PICTURE.crest[side]} alt="" />{personIn(state, side, reader).name}<small>{SIDE_NAME[side]}</small></h3>
            <h4>{dice.length > 0 ? `${count(dice.length, 'die', 'dice')} left in this round` : 'No dice left in this round'}</h4>
            {dice.length > 0 && <ul className="wr-dice-list">{byFace(dice).map(({ face, dice: { length } }) => <li key={face}><DieFace side={side} face={face} /><span>{length > 1 ? `${length} × ` : ''}{FACE_NAME[face]}</span></li>)}</ul>}
            <p>{count(p.hand.length, 'card')} in the hand. To draw: {p.strategyDeck.length} Strategy, {p.characterDeck.length} Character.</p>
            <p>{rings > 0 ? count(rings, 'Elven Ring') : 'No Elven Ring'}.</p>
            {p.tableCards.length > 0 && (
              <>
                <h4>On the table</h4>
                <ul className="wr-table-cards">{p.tableCards.map((id) => <li key={id}><button type="button" onClick={() => onSheet({ kind: 'card', cardId: id })}><b>{EVENT_CARD_BY_ID[id]!.name}</b><small>{EVENT_CARD_BY_ID[id]!.text}</small></button></li>)}</ul>
              </>
            )}
          </section>
        );
      })}
    </div>
  </WotrDialog>
);

/** Every line since the start, the newest round first. */
export const LogSheet: React.FC<SheetProps> = ({ state, reader, onClose }) => {
  const rounds = [...new Set(state.log.map((e) => e.round))];
  return (
    <WotrDialog title="What happened so far" className="wr-log" onClose={onClose}>
      {rounds.map((round) => (
        <section key={round}>
          <h3>Round {round}</h3>
          <ol>{state.log.filter((e) => e.round === round).map((e) => <li key={e.id} className={`is-${e.side}`}>{say(state, e.text, reader)}</li>)}</ol>
        </section>
      ))}
    </WotrDialog>
  );
};

// ---- Places ----

const FILTERS = ['now', 'own', 'theirs', 'points', 'all'] as const;
type Filter = (typeof FILTERS)[number];

/** Who stands there, in short: "4 units and Boromir". */
export const armyWords = (army: ArmyStack): string =>
  listNames([count(getArmyUnitCount(army), 'unit'), ...(army.nazgul > 0 ? [`${army.nazgul} Nazgûl`] : []), ...[...army.companions, ...army.minions].map(characterName)]);

/** Every place by its name, for those who do not find it on the map. */
export const PlacesSheet: React.FC<SheetProps & { now: ReadonlyMap<string, unknown> | undefined; onPlace: (id: string) => void }> = ({ state, reader, now, onPlace, onClose }) => {
  const [filter, setFilter] = useState<Filter>(now ? 'now' : 'points');
  const [text, setText] = useState('');
  const [first, second] = sidesFor(reader);
  const names: Record<Filter, string> = {
    now: 'Can be chosen now', own: reader ? 'Your armies' : SIDE_NAME[first!], theirs: SIDE_NAME[second!], points: 'Cities and strongholds', all: 'All',
  };
  const has = (id: string, side: Side) => [state.regions[id]!.army, state.regions[id]!.besiegedArmy].some((a) => a?.side === side);
  const word = text.trim().toLowerCase();
  const plain = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const list = REGIONS.filter((r) => (word ? plain(r.name).includes(plain(word)) || r.name.toLowerCase().includes(word)
    : filter === 'all' || (filter === 'now' ? now?.has(r.id) : filter === 'points' ? r.vp > 0 : has(r.id, filter === 'own' ? first! : second!))));
  return (
    <WotrDialog title="Places" className="wr-place-list" onClose={onClose}>
      <label className="wr-search"><Search size={18} aria-hidden="true" /><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name of a place" aria-label="Name of a place" /></label>
      <div className="wr-filters" role="group" aria-label="Which places">
        {FILTERS.filter((f) => f !== 'now' || now).map((f) => <button key={f} type="button" aria-pressed={!word && filter === f} onClick={() => { setText(''); setFilter(f); }}>{names[f]}</button>)}
      </div>
      <ul>
        {list.map((r) => {
          const { army, besiegedArmy, control } = state.regions[r.id]!;
          return (
            <li key={r.id}>
              <button type="button" onClick={() => onPlace(r.id)}>
                <span><b>{r.name}</b><small>{placeKind(r.id)}{r.vp > 0 && control && control !== r.nativeSide ? `, held by the ${SIDE_NAME[control]}` : ''}</small></span>
                {[army, besiegedArmy].map((a, i) => a && <em key={i} className={`is-${a.side}`}>{armyWords(a)}{i === 1 && ', under siege'}</em>)}
              </button>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="wr-text">There is no such place.</p>}
    </WotrDialog>
  );
};

/** "Stronghold of Gondor, 2 points", "Land of Rohan". */
function placeKind(id: string): string {
  const { nation, settlement, vp } = REGION_BY_ID[id]!;
  if (!settlement) return nation ? `Land of ${nationName(nation)}` : 'Open land';
  return `${capital(settlement)}${nation ? ` of ${nationName(nation)}` : ''}${vp > 0 ? `, ${count(vp, 'point')}` : ''}`;
}

const ArmyInfo: React.FC<{ state: WotrState; army: ArmyStack; reader: Reader; walls?: boolean; onWho: (who: Who) => void }> = ({ state, army, reader, walls, onWho }) => {
  const { dice, leads } = strengthOf(state, army);
  return (
    <div className={`wr-army is-${army.side}`}>
      <h4><img src={PICTURE.crest[army.side]} alt="" />{reader === army.side ? 'Your army' : `The army of ${state.players[army.side].name}`}{walls && ', behind the walls'}</h4>
      <p>{dice > 0 ? `In a battle: ${count(dice, 'die', 'dice')}${leads > 0 ? `, and ${count(Math.min(leads, dice), 'die', 'dice')} again if they miss` : ''}.` : 'Nobody who can fight.'}</p>
      <Troops army={army} onWho={onWho} />
    </div>
  );
};

/** What the map shows about one place, in words. */
export const PlaceInfo: React.FC<{ state: WotrState; id: string; reader: Reader; march: (() => void) | null; onWho: (who: Who) => void; onClose: () => void }> = ({ state, id, reader, march, onWho, onClose }) => {
  const def = REGION_BY_ID[id]!;
  const { army, besiegedArmy, control, freeCompanions, loneNazgul, loneMinions } = state.regions[id]!;
  const { fellowship: f } = state;
  const alone = [...freeCompanions, ...loneMinions];
  const nobody = !army && !besiegedArmy && alone.length + loneNazgul === 0;
  return (
    <section className="wr-info" aria-label={def.name}>
      <header>
        <h3>{def.name}</h3>
        <button type="button" onClick={onClose} aria-label={`Close: ${def.name}`}><X size={20} /></button>
      </header>
      <p>{placeKind(id)}.{def.settlement && control && def.settlement !== 'fortification' ? ` Held by the ${SIDE_NAME[control]}.` : ''}{def.nation ? ` ${capital(nationName(def.nation))}: ${stepsToWar(state, def.nation).toLowerCase()}.` : ''}</p>
      {f.mordorStep === null && f.regionId === id && <p>{f.revealed ? 'The Fellowship was found here.' : 'The Fellowship was last seen here.'}</p>}
      {army && <ArmyInfo state={state} army={army} reader={reader} onWho={onWho} />}
      {besiegedArmy && <ArmyInfo state={state} army={besiegedArmy} reader={reader} walls onWho={onWho} />}
      {loneNazgul > 0 && <p>{count(loneNazgul, 'Nazgûl flies', 'Nazgûl fly')} here.</p>}
      {alone.length > 0 && <Faces list={alone} detail={(who) => (COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId]).title} onWho={onWho} />}
      {nobody && <p>Nobody is here.</p>}
      {march && <button type="button" className="wr-btn is-go" onClick={march}>{army && besiegedArmy ? 'March or storm from here' : 'March or attack from here'}</button>}
    </section>
  );
};

// ---- One card, one character ----

/** One card, large, with what it does in letters that everybody can read. */
export const CardSheet: React.FC<{
  state: WotrState;
  play: Play;
  cardId: string;
  /** The hand it is in, if this device may see it. */
  hand: readonly string[];
  onCard: (cardId: string) => void;
  /** More than 6 cards: this one can go. */
  onPutAway?: () => void;
  onClose: () => void;
}> = ({ state, play, cardId, hand, onCard, onPutAway, onClose }) => {
  const { name, text, side, eventIcon, combat } = EVENT_CARD_BY_ID[cardId]!;
  const at = hand.indexOf(cardId);
  const dice = onPutAway ? [] : play.diceFor(cardId);
  const problem = at >= 0 && play.dice && dice.length === 0 ? play.cardProblem(cardId) : null;
  const turn = (step: number) => onCard(hand[(at + step + hand.length) % hand.length]!);
  return (
    <WotrDialog title={name} maxWidth={700} className="wr-one" onClose={onClose}>
      <div className="wr-one-card">
        <CardPicture cardId={cardId} />
        <div>
          <p>{text}</p>
          <h3>In a battle: {COMBAT[combat].name}</h3>
          <p>{COMBAT[combat].text}</p>
          {state.players[side].tableCards.includes(cardId) && <p className="wr-text">It lies on the table now.</p>}
          {problem && <p className="wr-why">{problem}</p>}
        </div>
        <p className="wr-needs"><DieFace side={side} face={eventIcon} /><span>To play it you need {faceWords(side, eventIcon)}. In a battle it needs no die.</span></p>
      </div>
      {at >= 0 && hand.length > 1 && (
        <nav className="wr-turn" aria-label="Your cards">
          <button type="button" onClick={() => turn(-1)} aria-label="Card before"><ChevronLeft size={22} /></button>
          <span>Card {at + 1} of {hand.length}</span>
          <button type="button" onClick={() => turn(1)} aria-label="Next card"><ChevronRight size={22} /></button>
        </nav>
      )}
      {(dice.length > 0 || onPutAway) && (
        <footer>
          {dice.map(({ dieId, label }, i) => <button key={dieId} type="button" className={i === 0 ? 'is-go' : ''} onClick={() => { onClose(); play.playCard(cardId, dieId); }}>{label}</button>)}
          {onPutAway && <button type="button" className="is-go" onClick={() => { onClose(); onPutAway(); }}>Put it away</button>}
        </footer>
      )}
    </WotrDialog>
  );
};

/** A companion or a minion: the picture from the box, what he can do, and where he is. */
export const WhoSheet: React.FC<{ state: WotrState; who: Who; onClose: () => void }> = ({ state, who, onClose }) => {
  const { name, title, abilitySummary, leadership } = COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId];
  const { status, regionId } = state.companions[who as CompanionId] ?? state.minions[who as MinionId];
  const where = who === state.fellowship.guideId ? 'Guides the Fellowship.'
    : status === 'in_fellowship' ? 'With the Fellowship.'
    : status === 'on_map' ? `In ${placeName(regionId!)}.`
    : status === 'eliminated' ? 'Not in the game any more.'
    : `Not in play yet. ${comesWhen(who) ?? ''}`;
  return (
    <WotrDialog title={name} maxWidth={700} className="wr-one" onClose={onClose}>
      <div className="wr-one-card">
        <CharacterCard who={who} />
        <div>
          <p><b>{title}.</b></p>
          <p>{where}</p>
          <p>{abilitySummary}</p>
          {who in COMPANIONS && who !== 'gollum' && <p>Outside the Fellowship he goes up to {count(companionMoveLimit(who as CompanionId), 'region')} at a time.</p>}
          {leadership > 0 && <p>In a battle he leads: {count(leadership, 'missed die is', 'missed dice are')} rolled again.</p>}
        </div>
      </div>
    </WotrDialog>
  );
};
