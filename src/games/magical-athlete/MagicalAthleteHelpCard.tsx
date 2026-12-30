import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { getRacerCardUrl, getTwistCardUrl, MA_ASSETS } from './assets';
import { getRacerDef, getTrackDef, GOLD_TROPHY_VALUES, RACERS, SILVER_TROPHY_VALUES, TRACKS, TWIST_CARDS } from './data';
import { getFinishSpace, getRacerDisplayName, getStartSpace } from './engine';
import { RacerCard } from './RacerCard';
import { OwnerTag } from './RacersPanel';
import { sayTo, statusOf } from './tell';
import type { ActiveRacer, MagicalAthleteState, RacerId, TrackSpace } from './types';

/** A window that can be opened over the table. */
export type OpenWindow =
  | { kind: 'space'; space: TrackSpace; racers: ActiveRacer[] }
  | { kind: 'rules' }
  | { kind: 'log' };

const Window: React.FC<{ title: string; wide?: boolean; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }> = ({ title, wide, onClose, footer, children }) => (
  <div className="tc-theme" data-theme="arcade">
    <TableDialog label={title} onDismiss={onClose} maxWidth={wide ? 1080 : 620} className={`bgh-dialog tc-dialog ma-window${wide ? ' is-wide' : ''}`}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      {children}
      {footer && <footer>{footer}</footer>}
    </TableDialog>
  </div>
);

/** The printed cards of one or more racers, with the text in large letters. */
export const CardsWindow: React.FC<{ cards: RacerId[]; onClose: () => void; /** Leave it out where the rules are open already. */ onRules?: () => void }> = ({ cards, onClose, onRules }) => (
  <Window
    title={getRacerDef(cards[0]).name} onClose={onClose}
    footer={(
      <>
        {onRules && <button type="button" onClick={onRules}>All rules and racers</button>}
        <button type="button" className="is-go" onClick={onClose}>{onRules ? 'Back to the game' : 'Back'}</button>
      </>
    )}
  >
    {cards.map((id, i) => {
      const { name, fullText } = getRacerDef(id);
      return (
        <section key={id} className="ma-big-card">
          <img src={getRacerCardUrl(id)} alt={`The card of ${name}`} draggable={false} />
          <div>
            {cards.length > 1 && <h3>{i === 0 ? 'Power it has right now' : `Also its card: ${name}`}</h3>}
            <p>{fullText}</p>
          </div>
        </section>
      );
    })}
  </Window>
);

function spaceText(s: MagicalAthleteState, { index, kind, arrowDelta = 0, whirlTarget }: TrackSpace): string {
  if (index === getFinishSpace(s)) return 'The finish. As soon as two racers are home, the race is over.';
  if (index === getStartSpace(s)) return 'All racers start here.';
  switch (kind) {
    case 'star': return 'Whoever stops here gets 1 point.';
    case 'trip': return 'Whoever stops here trips: on its next turn, that racer only stands up.';
    case 'arrow': return `Whoever stops here goes ${Math.abs(arrowDelta)} ${Math.abs(arrowDelta) === 1 ? 'space' : 'spaces'} ${arrowDelta > 0 ? 'ahead' : 'back'} at once.`;
    case 'whirl': return `Whoever stops here rides the tube to space ${whirlTarget}.`;
    case 'corner1': return 'The first corner. Nepo Baby starts here.';
    case 'corner2': return 'The second corner. It matters for Blimp and Gloth: their cards say how.';
    default: return 'Nothing special happens here.';
  }
}

export const SpaceWindow: React.FC<{ state: MagicalAthleteState; space: TrackSpace; racers: ActiveRacer[]; meId: string | null; onClose: () => void }> = ({ state, space, racers, meId, onClose }) => {
  const finish = space.index === getFinishSpace(state);
  return (
    <Window title={finish ? 'Finish' : space.index === getStartSpace(state) ? 'Start' : `Space ${space.index}`} onClose={onClose} footer={<button type="button" className="is-go" onClick={onClose}>Back to the game</button>}>
      <div className="ma-text">
        <p>{spaceText(state, space)}</p>
        {state.pinataSpaces.includes(space.index) && <p>There is a chip on it: whoever stops here first gets 1 more point.</p>}
        {state.activeTwists.includes('bonkbug_infestation') && !finish && Math.abs(space.index - getFinishSpace(state)) <= 2 && <p>The Bonkbugs are here: whoever stops here goes 5 spaces back.</p>}
        {racers.length > 0 && (
          <ul>
            {racers.map((r) => <li key={r.instanceId}><strong>{getRacerDisplayName(state, r)}</strong> <OwnerTag state={state} ownerId={r.ownerId} meId={meId} /> {statusOf(state, r)}</li>)}
          </ul>
        )}
      </div>
    </Window>
  );
};

/** What has happened, newest first. */
export const LogWindow: React.FC<{ state: MagicalAthleteState; meId: string | null; onClose: () => void }> = ({ state, meId, onClose }) => (
  <Window title="What happened so far" onClose={onClose}>
    <ol className="tc-news">
      {[...state.log].reverse().map((entry, i, all) => (
        <li key={entry.id}>
          {all[i - 1]?.race !== entry.race && <h3>Race {entry.race}</h3>}
          {sayTo(state, entry, meId)}
        </li>
      ))}
    </ol>
  </Window>
);

const PAGES = [['rules', 'Rules'], ['racers', 'All racers'], ['tracks', 'Tracks'], ['twists', 'Twist cards']] as const;

const RULES: readonly { title: string; lines: React.ReactNode[] }[] = [
  {
    title: 'Your team',
    lines: [
      'Draft order is shuffled at the start of each game. Everybody chooses four racers, one at a time, in two rounds. Whoever chose last goes first when the order turns around, and round 2 starts with the next player clockwise.',
      'With two players, round 2 reverses order so you choose eight each, and both of you run two racers in every race.',
    ],
  },
  {
    title: 'Four races',
    lines: [
      'Before each race, everybody chooses one racer in secret. Then all are shown together. Each racer runs only once.',
      'A race is over as soon as two racers are home.',
      <>The 1st gets {GOLD_TROPHY_VALUES.join(', ')} points in the four races, the 2nd gets {SILVER_TROPHY_VALUES.join(', ')}. Every chip is 1 point more.</>,
      'After four races, the most points win. If two have the same, more gold trophies win, and then the bigger trophy.',
    ],
  },
  {
    title: 'Your turn',
    lines: [
      'Use a power first if your racer has one for that. Then roll the die and walk. This walk is the main move.',
      'With two racers, you say before the race which one goes first. Both move on your turn, one after the other.',
    ],
  },
  {
    title: 'Words on the cards',
    lines: [
      <><b>Pass:</b> a racer passes another one if it starts a move behind it and ends that move ahead of it. When it walks back, it is the other way around.</>,
      <><b>Warp:</b> a jump to another space. It passes nobody, but it does stop on the new space.</>,
      <><b>Trip:</b> the racer lies down. On its next turn it only stands up. Powers for before the roll still work.</>,
    ],
  },
  {
    title: 'Who goes first?',
    lines: [
      'In the first race, whoever chose the first racer. After that, whoever had the racer that was farthest behind, or out first.',
      'With two or three players, it is whoever got the fewest points in the last race. If that is a tie, the die decides.',
    ],
  },
];

/** Every rule, racer, track and Twist card. */
export const RulesWindow: React.FC<{ onClose: () => void; onCards: (cards: RacerId[]) => void }> = ({ onClose, onCards }) => {
  const [page, setPage] = useState<(typeof PAGES)[number][0]>('rules');
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const racers = RACERS.filter((r) => `${r.name} ${r.fullText}`.toLowerCase().includes(words));
  return (
    <Window title="Rules and racers" wide onClose={onClose}>
      <div className="ma-pages" role="tablist" aria-label="Rules and racers">
        {PAGES.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={page === id} onClick={() => setPage(id)}>{label}</button>)}
      </div>
      {page === 'rules' && (
        <div className="ma-rules">
          {RULES.map(({ title, lines }) => <section key={title}><h3>{title}</h3>{lines.map((line, i) => <p key={i}>{line}</p>)}</section>)}
        </div>
      )}
      {page === 'racers' && (
        <>
          <label className="ma-search">
            <Search size={18} aria-hidden="true" />
            <input type="search" placeholder="Search for a name or a power" aria-label="Search for a name or a power" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <ul className="ma-cards ma-almanac">{racers.map((r) => <RacerCard key={r.id} id={r.id} onCards={onCards} />)}</ul>
          {racers.length === 0 && <p>No racer has that name or power.</p>}
        </>
      )}
      {page === 'tracks' && (
        <div className="ma-rules">
          {Object.values(TRACKS).map((t) => <section key={t.id}><h3>{t.name}</h3><img src={MA_ASSETS.boards[t.id]} alt="" loading="lazy" draggable={false} /><p>{t.subtitle}</p></section>)}
        </div>
      )}
      {page === 'twists' && (
        <>
          <p className="ma-text">On {getTrackDef('twisty_twirl').name}, the first racer past space 13 turns one over, and it changes the race for everybody. The deck is new in every game, and the cards from your last games come late.</p>
          <ul className="ma-twists">
            {TWIST_CARDS.map((tw) => <li key={tw.id}><img src={getTwistCardUrl(tw.id)} alt="" loading="lazy" decoding="async" draggable={false} /><p><strong>{tw.name}</strong> {tw.fullText}</p></li>)}
          </ul>
        </>
      )}
    </Window>
  );
};
