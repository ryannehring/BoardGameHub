import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, BookOpen, Check, Compass, Layers, Sparkles, Star, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { WoodblockCard } from './components/EternalCardVisuals';
import {
  cardImage, cardName, ED_ASSETS, ETERNAL_BY_ID, ETERNALS, FAMILY_NOTE, FIELD_NAME, KEY_BONUSES, RECIPES, RULE_LINE, SIDE_BY_SIDE, sideBySideCounts,
  STAGES, STAR_GOAL, STAR_ORDER, suitColors, suitLabel, COLOR_NAME, type EternalDef,
} from './data';
import { activeCurses, revivedSlots, rowNeed, stageOf } from './engine';
import { goalRows, laneName, powerText } from './tell';
import type { Card, CreateOptions, EternalId, EternalState, Family, FieldRule, RowId, StageId } from './types';
import { THEME } from './viewHelpers';

export type HelpTab = 'rules' | 'eternals' | 'lanes';
export type HelpTarget =
  | { kind: 'eternal'; id: EternalId }
  /** The Eternals that still sleep beside a lane. */
  | { kind: 'sleepers'; row: RowId }
  | { kind: 'field'; rule: FieldRule; row?: RowId }
  | { kind: 'card'; card: Card }
  | { kind: 'guide'; tab: HelpTab };

const PLACE: Record<RowId, string> = { top: 'top lane', mid: 'middle lane', bot: 'bottom lane' };
const ALL_FIELDS: FieldRule[] = [
  'mountain', 'cave', 'camp', 'valley', 'riverbank', 'forest', 'desert', 'grassland', 'labyrinth', 'lake', 'swamp', 'castle', 'lost-forest', 'fog', 'festival',
];

const FIELD_TIPS: Record<FieldRule, string> = {
  mountain: 'Start low. A Rare counts as at least one step: after a 3 and a Rare comes a 5 or more. Behind a 9 only Rares fit.',
  cave: 'Start high. A Rare counts as at least one step: after a 7 and a Rare comes a 5 or less. Behind a 1 only Rares fit.',
  camp: 'The easiest lane: any number is right.',
  valley: 'Only 2, 4, 6 and 8.',
  riverbank: 'Only 1, 3, 5, 7 and 9.',
  forest: 'Next to a 4 there can be no 3 and no 5.',
  desert: 'Next to a 2 there must be a 1 or a 3. A Rare counts as one step. 9 and 1 are not next to each other.',
  grassland: 'Only very low and very high cards: 1, 2, 3, 4, 8 and 9.',
  labyrinth: 'With four spaces it goes like 2, 7, 7, 2: the two cards in the middle share a number. A space that mirrors a Rare takes any number.',
  lake: 'Any color may start. Purple cards and Rares stand for the color that is due. Two purple cards never lie side by side.',
  swamp: 'Any color may start. Purple cards and Rares stand for the color that is due.',
  castle: 'The first card sets the color. No number comes twice.',
  'lost-forest': 'The first card sets the color. Next to a 4, the numbers from 2 to 6 do not fit.',
  fog: 'The first card sets the number. Two cards of one color still never lie side by side.',
  festival: 'While it lies open, everybody may play one or two cards in a turn, on the lanes or into the River.',
};

const LAST_FILL: Record<RowId, string> = {
  top: 'brings the Camp card. It goes on another lane, and from then on any number fits there',
  mid: 'brings all three Hearts back',
  bot: 'lights a Star',
};

/** What a stage adds to the rules of the first one. */
export function stageRules(stage: StageId, plus: boolean): string[] {
  switch (stage) {
    case 'A':
      return plus ? ['Medusa always sleeps beside the bottom lane.', 'The River has no Rare at the start. Medusa’s power card can bring one.'] : [];
    case 'B':
      return [
        'Four Eternals sleep beside the top lane. Each one that you wake is a Key.',
        'The newest of them stays alone. Its Jewel costs a 4 or any two cards. When the next one wakes, it joins the others, and its curse is back.',
        'A Star, or a Star card, gives you a purple card of your choice.',
        plus ? 'While the Festival lies open, you must play two cards in a turn.' : 'While the Festival lies open, you may play two cards in a turn.',
        ...(plus ? ['When everybody has played once (with two players: twice), the Gate Keeper plays a card. Without a card left, you lose.'] : []),
      ];
    case 'C':
      return [
        'Two color patterns are open. Build them with the cards on the lanes. The place does not matter.',
        plus ? 'Both must stand at the same time, the left one further left. That is a Key. Rares, the Minotaur and Camp do not count.' : 'One of them is enough for a Key, and then two new ones come. Rares, the Minotaur and Camp count as any color.',
        'A card of two colors counts as either of them. A pattern is done only when its last card lands.',
        'A Star, or a Star card, gives you a purple card of your choice.',
      ];
    case 'D':
      return [
        'Cover a Skull with a number of its color: this number is your hit against the Gate Keeper.',
        'A Key mark on the way down is a Key. Then the Gate Keeper is back at 20, and whatever you hit too much is lost.',
        'When everybody has played once (with two players: twice), the Gate Keeper plays a card. Skulls go on the first lane where they fit. Without a card left, you lose.',
        'A Star, or a Star card, gives you a White Skull. Put it on a colored Skull, and any color can cover it.',
        ...(plus ? ['Only the player with the color of the Key can win it. The Gate Keeper hits back after each Key, and the last hit must be exact.'] : []),
      ];
    case 'E':
      return [
        `Everybody has secret tasks. ${plus ? 'The player before you does yours.' : 'You do your own.'} Two of them bring your Key home. With two or three players, more tasks bring the other Keys home.`,
        'The 1st Star lets you use your discs. The 2nd one opens all tasks. The 3rd, 4th and 5th show all hands once.',
        'One task is to hold a 1 to 5 of your own color at the 3rd or 4th Star. Cards of two colors count, Rares do not.',
        ...(plus ? ['All Keys must be home before the 4th Star. Then everybody must hold a 1 to 5 of their own color.'] : []),
      ];
    default:
      return [
        'Four things bring a Key and a bonus: all three Jewels from the hand, the River set of five 5s and 7s, four covered discs, and four Stars.',
        'Everybody starts with the 8 cards of an Eternal, and it helps only them.',
        'A Star, or a Star card, gives you one of the Gate Keeper’s cards.',
        'When the River holds five cards, you may use one set of them before they wash away.',
        'Once in a match you may take an Eternal that you wake to your own area (with two players: twice). Then its curse hits only you.',
        'When the bottom lane is full for the 4th time, the Dragon wakes. Its cards go under your deck, and four new Eternals come.',
        ...Object.values(KEY_BONUSES).map((bonus) => `${bonus.name}: ${lowerFirst(bonus.text)}`),
      ];
  }
}

const lowerFirst = (text: string) => text[0]!.toLowerCase() + text.slice(1);

type Tone = 'curse' | 'help' | 'gold' | 'power';

const Note = ({ tone, title, children }: { tone: Tone; title?: string; children: React.ReactNode }) => (
  <div className="ed-note" data-tone={tone}>
    {title && <b>{title}</b>}
    <p>{children}</p>
  </div>
);

function statusOf(game: EternalState | null, et: EternalDef): { text: string; tone?: Tone } | null {
  if (!game) return null;
  const slot = revivedSlots(game).find((entry) => entry.slot.eternal === et.id)?.slot;
  if (slot?.jewel) return { text: et.power ? 'Awake, and sealed' : 'Sealed: its curse is over', tone: 'help' };
  if (slot) return et.power ? { text: et.family === 'E' ? 'Awake' : 'Awake: it helps', tone: 'help' } : { text: 'Awake: its curse works', tone: 'curse' };
  const row = (Object.keys(PLACE) as RowId[]).find((id) => game.sleeping[id].includes(et.id));
  return { text: row ? `Sleeps beside the ${PLACE[row]}` : 'Not in this match' };
}

const Status = ({ game, et }: { game: EternalState | null; et: EternalDef }) => {
  const status = statusOf(game, et);
  return status && <span className="ed-status" data-tone={status.tone}>{status.text}</span>;
};

const curseTitle = (et: EternalDef) => (et.power ? (et.family === 'E' ? 'When it wakes' : 'While it is awake') : 'Its curse');
/** Printed on the card of the Eternal, but only true for the stage on the table. */
const abilityText = (game: EternalState | null, et: EternalDef) => (game && et.ability !== 'none' ? powerText(game, { id: et.id, kind: 'ability', eternal: et.id }) : et.abilityDesc);

function deckOf(et: EternalDef): Card[] {
  return et.deck.map((spec, i): Card => {
    const id = `${et.id}-${i}`;
    switch (spec.kind) {
      case 'ability':
        return { id, kind: 'ability', eternal: et.id };
      case 'rare':
        return { id, kind: 'rare', idNum: i };
      case 'skull':
        return { id, kind: 'skull', suit: spec.suit as 'red' };
      default:
        return { id, kind: 'number', suit: spec.suit!, n: spec.n! };
    }
  });
}

/** Which Eternal forbids this card on the lanes right now. */
function cursedBy(game: EternalState, card: Card): EternalDef | undefined {
  return activeCurses(game).map(({ eternal }) => ETERNAL_BY_ID[eternal]).find((et) =>
    card.kind === 'rare' ? et.curseRare : card.kind === 'number' && (et.curseNumbers.includes(card.n) || et.curseSuits.includes(card.suit)));
}

/** `odd`: a lane lies open where two cards of one color or number may touch. */
const cardLines = (card: Card, odd: boolean): string[] => {
  switch (card.kind) {
    case 'rare':
      return ['It stands for any color and any number. It fits every lane, and every set for a Jewel.', 'On Mountain and Cave it counts as at least one step: after a 3 and a Rare comes a 5 or more.'];
    case 'skull':
      return card.suit === 'white'
        ? ['Put it on a colored Skull on a lane. Then a number of any color may cover it.', 'It cannot go on an empty space, into the River or into a Jewel.']
        : [
            'It goes on the next free space of a lane. Two cards of one color still never lie side by side.',
            `The space is not filled yet: a ${COLOR_NAME[card.suit].toLowerCase()} number or a Rare must cover the Skull first.`,
            'It cannot go into the River.',
          ];
    case 'number': {
      const [a, b] = suitColors(card.suit).map((color) => COLOR_NAME[color].toLowerCase());
      return a === b
        ? [`It never lies next to another ${a} card or another ${card.n}.${odd ? ' Castle, Lost Forest and Fog have rules of their own.' : ''}`]
        : [`It is ${a} and ${b}. On a lane you choose which color touches the card on its left. The other one touches the next card.`, 'For a Jewel it counts as either color.'];
    }
    default:
      return [];
  }
};

const FAMILIES: Family[] = ['A', 'B', 'C', 'D', 'E'];

/** Everything there is to look up: a card, a lane, an Eternal, and all the rules. */
export function EternalHelpCard({ start, game, chosen, canWake, onWake, onClose }: {
  start: HelpTarget;
  game: EternalState | null;
  /** Before the match: what is going to be played. */
  chosen?: Pick<CreateOptions, 'stage' | 'mode'>;
  /** Offered during a wake choice so tapping a portrait lets the player wake directly. */
  canWake?: readonly EternalId[];
  onWake?: (id: EternalId) => void;
  onClose: () => void;
}) {
  const [trail, setTrail] = useState<HelpTarget[]>([start]);
  const target = trail[trail.length - 1]!;
  const open = (next: HelpTarget) => setTrail([...trail, next]);

  const eternalPage = (et: EternalDef) => (
    <>
      <div className="ed-help-top">
        <img src={ED_ASSETS.eternal(et.id)} alt="" />
        <div>
          <h3>{et.name}</h3>
          <Status game={game} et={et} />
          <Note tone={et.power ? 'help' : 'curse'} title={curseTitle(et)}>{et.curse}.</Note>
          <Note tone="power" title="Its power card">{abilityText(game, et)}</Note>
          {onWake && canWake?.includes(et.id) && (
            <button type="button" className="ed-btn is-go" onClick={() => onWake(et.id)}>Wake {et.name}</button>
          )}
        </div>
      </div>
      <h4>{et.deck.length ? 'Whoever wakes it gets these 8 cards' : 'Whoever wakes it gets 8 cards that nobody has seen'}</h4>
      <div className="ed-help-deck">{deckOf(et).map((card) => <WoodblockCard key={card.id} card={card} />)}</div>
      <h4>All Eternals</h4>
      <div className="ed-help-pills">
        {ETERNALS.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === et.id} data-tone={statusOf(game, item)?.tone} onClick={() => setTrail([...trail.slice(0, -1), { kind: 'eternal', id: item.id }])}>{item.name}</button>
        ))}
      </div>
    </>
  );

  const eternalRow = (id: EternalId, status = true) => {
    const et = ETERNAL_BY_ID[id];
    return (
      <button key={id} type="button" className="ed-help-row" onClick={() => open({ kind: 'eternal', id })}>
        <img src={ED_ASSETS.eternal(id)} alt="" />
        <span>
          <b>{et.name}</b> {status && <Status game={game} et={et} />}
          <span data-tone={et.power ? 'help' : 'curse'}>{et.curse}.</span>
          <small>Power card: {lowerFirst(abilityText(game, et))}</small>
        </span>
      </button>
    );
  };

  const sleepersPage = (row: RowId) => (
    <>
      <p className="ed-help-lead">
        When {laneName(game!, row)} is full, one of these wakes. You get its 8 cards, but its curse starts for everybody. Tap one to see its cards.
      </p>
      <div className="ed-help-list">{game!.sleeping[row].map((id) => eternalRow(id, false))}</div>
    </>
  );

  const fieldPage = (rule: FieldRule, row?: RowId) => {
    const lane = row && game?.rows[row];
    return (
      <>
        <div className="ed-help-top">
          <img src={ED_ASSETS.field(rule)} alt="" />
          <div>
            <h3>{FIELD_NAME[rule]}</h3>
            {lane && <span className="ed-status">{lane.closed ? 'Finished' : `The ${PLACE[row]}, filled ${lane.lap} of 4 times`}</span>}
            <Note tone="gold" title="Its rule">{RULE_LINE[rule]} {FIELD_TIPS[rule]}</Note>
            {sideBySideCounts(rule) && <Note tone="gold" title="On this lane, too">{SIDE_BY_SIDE}</Note>}
            {lane && !lane.closed && (
              <Note tone="help" title="When it is full">
                It takes {rowNeed(game!, row)} cards this time{lane.lap < 3 ? ', and one more each time' : ''}. {lane.lap < 3 ? 'Each time one of the Eternals beside it wakes. ' : ''}
                The 4th time {game!.sleeping[row].length > 3 - lane.lap ? 'the last Eternal wakes' : LAST_FILL[row]}. Then the lane is finished.
                {lane.stack?.length ? ' After each time it gets a new rule.' : ''}
              </Note>
            )}
          </div>
        </div>
        <h4>All lanes</h4>
        <div className="ed-help-pills">
          {ALL_FIELDS.map((item) => <button key={item} type="button" aria-pressed={item === rule} onClick={() => setTrail([...trail.slice(0, -1), { kind: 'field', rule: item }])}>{FIELD_NAME[item]}</button>)}
        </div>
      </>
    );
  };

  const cardPage = (card: Card) => {
    if (card.kind === 'ability' || card.kind === 'special') {
      const et = card.kind === 'ability' ? ETERNAL_BY_ID[card.eternal] : null;
      return (
        <div className="ed-help-top">
          <img src={cardImage(card)} alt="" />
          <div>
            <h3>{cardName(card)}</h3>
            <Note tone="power" title="What it does">{et ? abilityText(game, et) : powerText(game!, card)}</Note>
            <Note tone="gold">Using it is your whole turn. You can also put it into the River, or pay with it where any card will do.</Note>
            {et && <button type="button" className="ed-btn" onClick={() => open({ kind: 'eternal', id: et.id })}>See {et.name} and its cards</button>}
          </div>
        </div>
      );
    }
    const et = game && cursedBy(game, card);
    return (
      <div className="ed-help-top">
        <img src={cardImage(card)} alt="" />
        <div>
          <h3>{card.kind === 'number' ? `${suitLabel(card.suit)} ${card.n}` : cardName(card)}</h3>
          {et && <Note tone="curse" title={`${et.name}’s curse`}>{et.curse}. You can still put this card into the River, pay for a Jewel with it, or pass it to somebody.</Note>}
          {cardLines(card, game ? Object.values(game.rows).some((lane) => !lane.closed && !sideBySideCounts(lane.rule)) : false).map((line) => <Note key={line} tone="gold">{line}</Note>)}
        </div>
      </div>
    );
  };

  const stage = game ? stageOf(game) : chosen?.stage ?? 'A';
  const more = stageRules(stage, (game ?? chosen)?.mode === 'advanced');
  const rulesPage = (
    <div className="ed-rules">
      <section>
        <h4><Star size={17} /> The goal</h4>
        <p>You all play together, and you win or lose together. {STAGES.find(({ id }) => id === stage)!.goal}{stage === 'A' ? ' These are the Stars:' : ''}</p>
        {stage === 'A' && (
          <ul className="ed-help-stars">
            {(game ? goalRows(game) : STAR_ORDER.map((id) => ({ id, done: false, text: STAR_GOAL[id] }))).map((row) => (
              <li key={row.id} data-done={row.done || undefined}><img src={ED_ASSETS.tokens.star} alt="" /> {row.text}{row.done && <Check size={16} aria-label="lit" />}</li>
            ))}
          </ul>
        )}
        {more.length > 0 && <ul>{more.map((line) => <li key={line}>{line}</li>)}</ul>}
      </section>
      <section>
        <h4><Sparkles size={17} /> Your turn: do one of these</h4>
        <ul>
          <li><b>Play a card on a lane.</b> It goes on the next free space, and it must follow the rule of the lane. {SIDE_BY_SIDE}</li>
          <li><b>Put a card into the River.</b></li>
          <li><b>Use a power card.</b> It says what it does.</li>
          <li><b>Make a Jewel.</b> Pay with a set of cards that is still open. They go into the River, and one curse ends.</li>
          <li><b>Pass a card to somebody.</b> It costs one of the three Hearts that you share.</li>
        </ul>
        <p>Then you draw until you hold three cards.</p>
      </section>
      <section>
        <h4><Layers size={17} /> Full lanes</h4>
        <p>A lane takes 4 cards, the next time 5, then 6 and then 7. When it is full, its cards go away, and you choose who wakes of the Eternals beside it. Its 8 cards go under your deck, and its curse starts for everybody.</p>
        <p>The 4th time nobody wakes. The top lane {LAST_FILL.top}. The middle lane {LAST_FILL.mid}. The bottom lane {LAST_FILL.bot}.</p>
      </section>
      <section>
        <h4><img src={ED_ASSETS.tokens.jewel} alt="" /> Curses and Jewels</h4>
        <p>A curse says which cards nobody can play on a lane. Such cards can still go into the River, pay for a Jewel, or be passed on.</p>
        <p>A Jewel seals one Eternal, and its curse is over. Every set works only once in a match.</p>
      </section>
      <section>
        <h4><AlertTriangle size={17} /> How you lose</h4>
        <ul>
          <li><b>No card.</b> Whoever starts a turn without a card loses the match for everybody. Fill lanes to get new cards, or let somebody pass you one.</li>
          <li><b>The River.</b> The fifth card washes it away, and you get a Rare for it. There are only three. If it fills up when none is left, everybody loses.</li>
        </ul>
      </section>
      <section>
        <h4><img src={ED_ASSETS.tokens.disc.red} alt="" /> Talking</h4>
        <p>Plan together as much as you like, but never say which numbers you hold. Point instead: on your turn you can put your two discs on lanes or on the River. That is where you have something good.</p>
      </section>
      <section>
        <h4><BookOpen size={17} /> The six stages</h4>
        <ul>{STAGES.map((item) => <li key={item.id}><b>{item.name}.</b> {item.goal}</li>)}</ul>
      </section>
    </div>
  );

  const eternalsPage = FAMILIES.map((family) => (
    <React.Fragment key={family}>
      <h4>{FAMILY_NOTE[family]}</h4>
      <div className="ed-help-list">{ETERNALS.filter((et) => et.family === family).map((et) => eternalRow(et.id))}</div>
    </React.Fragment>
  ));

  const lanesPage = (
    <>
      <p className="ed-help-lead">{SIDE_BY_SIDE} And each lane has a rule of its own.</p>
      <div className="ed-help-list">
        {ALL_FIELDS.map((rule) => (
          <button key={rule} type="button" className="ed-help-row" onClick={() => open({ kind: 'field', rule })}>
            <img src={ED_ASSETS.field(rule)} alt="" />
            <span><b>{FIELD_NAME[rule]}</b><span>{RULE_LINE[rule]}</span></span>
          </button>
        ))}
      </div>
      <h4>Sets for a Jewel. Each one works once</h4>
      <ul className="ed-help-sets">
        {RECIPES.map((recipe) => {
          const used = game ? !game.recipes.includes(recipe.id) : false;
          return <li key={recipe.id} data-used={used || undefined}><b>{recipe.name}</b> {recipe.shortRule}{used && ' (used, or not in this match)'}</li>;
        })}
      </ul>
    </>
  );

  const tab = target.kind === 'guide' ? target.tab : null;
  const name = target.kind === 'eternal' ? ETERNAL_BY_ID[target.id].name
    : target.kind === 'sleepers' ? 'Who sleeps here'
    : target.kind === 'field' ? FIELD_NAME[target.rule]
    : target.kind === 'card' ? cardName(target.card)
    : 'All the rules';
  return (
    <div className="tc-theme" data-theme={THEME}>
      <TableDialog label={name} onDismiss={onClose} maxWidth={820} className="bgh-dialog tc-dialog ed-sheet is-wide">
        <header>
          {trail.length > 1 && <button type="button" className="tc-close" aria-label="Back" onClick={() => setTrail(trail.slice(0, -1))}><ArrowLeft size={22} /></button>}
          <nav aria-label="Look up">
            {([['rules', 'Rules', <BookOpen key="i" size={16} />], ['eternals', 'Eternals', <Layers key="i" size={16} />], ['lanes', 'Lanes and sets', <Compass key="i" size={16} />]] as const).map(([id, label, icon]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => open({ kind: 'guide', tab: id })}>{icon} {label}</button>
            ))}
          </nav>
          <button type="button" className="tc-close" aria-label={`Close: ${name}`} onClick={onClose}><X size={22} /></button>
        </header>
        <div className="ed-help" key={trail.length}>
          {target.kind === 'eternal' && eternalPage(ETERNAL_BY_ID[target.id])}
          {target.kind === 'sleepers' && sleepersPage(target.row)}
          {target.kind === 'field' && fieldPage(target.rule, target.row)}
          {target.kind === 'card' && cardPage(target.card)}
          {tab === 'rules' && rulesPage}
          {tab === 'eternals' && eternalsPage}
          {tab === 'lanes' && lanesPage}
        </div>
      </TableDialog>
    </div>
  );
}
