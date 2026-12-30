import React, { useState } from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { ABILITY_NAME, COALITION_NAME, COALITIONS, PAMIR_ASSETS, REGION_NAME, SUIT_HEX, SUIT_NAME, SUITS, abilityText } from '../data';
import { actionBlocker, bordersFor, dominanceLeft, hostageDue, isPrinted, purchaseCost, rulerOf, scoring, tribesIn } from '../engine';
import type { Ledger } from '../ledger';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { actWords, basisText, bribeWords, countsText, inForce, lastCheckText, personWords, pieces, playCost, playWords, points, prizeWords, redInMarket, say, sideChange, starWords, verdictText } from '../tell';
import type { Card, CourtCard, PamirState, RegionId, Side, Suit } from '../types';
import { ACT_NAME, buyBlocker, placeOf, seatCylinderSrc, SUIT_SYMBOL } from '../viewHelpers';
import { listed, roadName, rupees, SIDE } from '../words';
import { CardLine, nameOfCard, SideBadge, Spies, SuitBadge, Thumb } from './CardFaces';

/** What somebody has tapped to read about it. */
export type Open =
  | { kind: 'card'; card: Card }
  | { kind: 'region'; region: RegionId }
  | { kind: 'person'; seat: number }
  | { kind: 'score' | 'suit' | 'force' | 'rules' | 'log' | 'wakhan' | 'hotkeys' };

export const Win: React.FC<{ title: React.ReactNode; label: string; onClose: () => void; wide?: boolean; testId?: string; children: React.ReactNode; foot?: React.ReactNode }> = ({
  title, label, onClose, wide, testId, children, foot,
}) => (
  <div className="tc-theme" data-theme="burgundy" data-testid={testId}>
    <TableDialog label={label} onDismiss={onClose} maxWidth={wide ? 860 : 600} className="bgh-dialog tc-dialog pp-win">
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${label}`}><X size={22} /></button>
      </header>
      <div className="pp-win-body">{children}</div>
      {foot && <div className="pp-win-foot">{foot}</div>}
    </TableDialog>
  </div>
);

export interface WindowProps {
  game: PamirState;
  ledger: Ledger;
  /** The seat that reads: "you". */
  me: number | null;
  onOpen: (next: Open) => void;
  onClose: () => void;
}

/* ------------------------------------------------------------------ a card */

interface CourtWordsProps {
  game: PamirState;
  card: CourtCard;
  /** Who would play it. */
  seat: number;
  inCourt: boolean;
  /** The card can be used now, or this says why it cannot. */
  asked: boolean;
}

const CourtWords: React.FC<CourtWordsProps> = ({ game, card, seat, inCourt, asked }) => {
  const change = inCourt ? null : sideChange(game, card, seat);
  const bribe = inCourt ? null : bribeWords(game, card, seat);
  const prize = prizeWords(card);
  return (
    <>
      {!inCourt && (
        <section>
          <h3>When you play it</h3>
          <ul>{playWords(game, card, seat).map((line) => <li key={line}>{line}</li>)}</ul>
          {change && <p className="pp-warn">{change.text}</p>}
          {bribe && <p className="pp-warn">{bribe}</p>}
        </section>
      )}
      <section>
        <h3>{inCourt ? 'What it can do' : 'Later, lying in front of you, it can'}</h3>
        {card.actions.length > 0 && (
          <ul>
            {card.actions.map((act) => {
              const why = asked && actionBlocker(game, card, act);
              return <li key={act}><b>{ACT_NAME[act]}:</b> {actWords(card, act)}{why && <span className="pp-not"> Not now: {why}</span>}</li>;
            })}
          </ul>
        )}
        {card.ability && <p><b>{ABILITY_NAME[card.ability]}:</b> {abilityText(card)}</p>}
        <p>{starWords(card)}</p>
        {card.patriot && <p>A patriot of {SIDE[card.loyalty]}: 1 influence with them.</p>}
        {prize && <p>{prize}</p>}
      </section>
      {card.flavor && <details><summary>The story behind it</summary><p>{card.flavor}</p></details>}
    </>
  );
};

/** What a card does, in sentences, and the one thing one can do with it now. */
export const CardWindow: React.FC<Omit<WindowProps, 'onOpen'> & {
  card: Card;
  /** Whose prices and bribes are told. */
  seat: number;
  /** This player acts now and nothing else is open. */
  open: boolean;
  /** Why the card cannot be played now. */
  playBlocker: string | null;
  /** What this card in one's own court could do now. */
  canUse: boolean;
  onBuy: (row: number, col: number) => void;
  onPlay: (card: CourtCard, side: Side) => void;
  onUse: (card: CourtCard) => void;
  children?: React.ReactNode;
}> = ({ game, ledger, me, card: asked, seat, open, playBlocker, canUse, onBuy, onPlay, onUse, onClose, children }) => {
  const [whole, setWhole] = useState(false);
  // It may have moved since it was tapped.
  const found = placeOf(game, asked.id);
  const card = found?.card ?? asked;
  const place = found?.place;
  const name = nameOfCard(card);
  const person = game.players[seat]!;
  const court = card.kind === 'court' ? card : null;
  const inHand = place?.in === 'hand' && place.seat === seat;

  let foot: React.ReactNode = null;
  if (place?.in === 'market') {
    const cost = purchaseCost(game, place.row, place.col, seat);
    const unbuyable = isPrinted(game) && card.kind === 'event' && card.code === 'public-withdrawal';
    const why = unbuyable ? 'Nobody can buy this card.' : !open ? (me === null ? 'It is for sale in the market.' : 'You can buy it when it is your turn.') : buyBlocker(game, place.row, place.col);
    foot = why
      ? <p data-testid="pp-buy-reason">{why}</p>
      : (
        <>
          <p>You have {rupees(person.rupees)}.{cost > 0 && place.col > 0 && ' What you pay goes onto the cards to its left.'}</p>
          <button type="button" className="pp-btn is-gold" data-testid="pp-buy-confirm" onClick={() => onBuy(place.row, place.col)}>{cost ? `Buy it for ${rupees(cost)}` : 'Take it for free'}</button>
        </>
      );
  } else if (inHand && court) {
    foot = playBlocker ? <p>{playBlocker}</p> : person.court.length === 0
      ? <><p>{playCost(game, court, seat)}</p><button type="button" className="pp-btn is-gold" data-testid="pp-play-right" onClick={() => onPlay(court, 'right')}>Play it</button></>
      : (
        <>
          <p>At which end of your court? Spies walk from card to card, otherwise it does not matter.</p>
          <div className="pp-ends">
            <button type="button" className="pp-btn is-gold" data-testid="pp-play-left" onClick={() => onPlay(court, 'left')}>Play it left</button>
            <span aria-hidden="true">{person.court.map((item) => <Thumb key={item.id} card={item} />)}</span>
            <button type="button" className="pp-btn is-gold" data-testid="pp-play-right" onClick={() => onPlay(court, 'right')}>Play it right</button>
          </div>
        </>
      );
  } else if (place?.in === 'court' && place.seat === seat && court && canUse) {
    foot = <><p>This card can act now.</p><button type="button" className="pp-btn is-gold" onClick={() => onUse(court)}>Use it</button></>;
  }

  const lender = court && place?.in === 'court' ? hostageDue(game, court) : null;
  return (
    <Win label={name} onClose={onClose} testId="pp-card-window" foot={foot} title={<>{court && <SuitBadge suit={court.suit} rank={court.rank} />} {name}</>}>
      <div className="pp-about-card" data-kind={card.kind} data-whole={whole || undefined}>
        {card.image && (
          <button type="button" className="pp-picture" onClick={() => setWhole(!whole)} aria-label={whole ? 'Make the picture smaller' : 'Show the whole card'}><img src={card.image} alt="" /></button>
        )}
        <div className="pp-text">
          {children}
          {place?.in === 'market' && place.rupees > 0 && <p><b>{rupees(place.rupees)}</b> {place.rupees === 1 ? 'lies' : 'lie'} on it. Whoever buys the card gets {place.rupees === 1 ? 'it' : 'them'}.</p>}
          {place?.in === 'court' && <p>In {place.seat === me ? 'your court' : `the court of ${game.players[place.seat]!.name}`}. {REGION_NAME[court!.region]}, {SUIT_NAME[court!.suit].toLowerCase()} card.</p>}
          {court && place?.in === 'court' && court.spies.length > 0 && (
            <section>
              <h3>Spies on this card</h3>
              <p className="pp-spy-list"><Spies game={game} card={court} ledger={ledger} me={me} /></p>
              {lender && <p>{lender.seat === me ? 'You have' : `${game.players[lender.seat]!.name} has`} more spies here than anybody else, so using the card costs its owner {rupees(lender.cost)}.</p>}
            </section>
          )}
          {court ? <CourtWords game={game} card={court} seat={place?.in === 'court' ? place.seat : seat} inCourt={place?.in === 'court'} asked={open && place?.in === 'court' && place.seat === seat && isPrinted(game)} />
            : card.kind === 'event' ? (
              <>
                <section><h3>When you buy it{card.buyTitle && `: ${card.buyTitle}`}</h3><p>{card.buyLine}</p></section>
                <section><h3>When it is thrown out of the market{card.discardTitle && `: ${card.discardTitle}`}</h3><p>{card.discardLine}</p></section>
              </>
            ) : <CheckWords game={game} />}
        </div>
      </div>
    </Win>
  );
};

/* ------------------------------------------------------------------ Dominance Checks */

const CheckWords: React.FC<{ game: PamirState }> = ({ game }) => (
  <>
    <p>This is the card that brings points. It is scored when somebody buys it, when it lies at the left end of the market at the end of a turn, or when a second red card comes into the market.</p>
    <ul>
      <li>Is one side at least 4 armies and roads ahead of both others? Then it is dominant: whoever backs it with the most influence gets 5 points, the next 3, then 1. All armies and roads leave the map.</li>
      <li>If not, the most tribes, spies and gifts get 3 points, the next 1.</li>
      <li>Whoever is 4 points ahead of everybody else after a check wins at once.</li>
    </ul>
    <p>{lastCheckText(game)}</p>
  </>
);

/** Who would get points if a check came now. */
export const ScoreWindow: React.FC<WindowProps> = ({ game, me, onClose }) => {
  const left = dominanceLeft(game);
  const { blocks, needed, dominant, basis, points: gets } = scoring(game, left <= 1);
  const order = game.players.map(({ id }) => id).sort((a, b) => gets[b]! - gets[a]! || basis[b]! - basis[a]!);
  return (
    <Win label="If it were scored now" title="If it were scored now" onClose={onClose} testId="pp-score-window">
      <div className="pp-counts">
        {COALITIONS.map((side) => <span key={side} data-top={side === dominant || undefined}><img src={ART.blocks[side]} alt="" /><b>{blocks[side]}</b>{COALITION_NAME[side]}</span>)}
      </div>
      <p>{verdictText(blocks, dominant, needed)} {countsText(dominant)}</p>
      <ol className="pp-ranks">
        {order.map((seat) => (
          <li key={seat} data-gets={gets[seat]! > 0 || undefined}>
            <img src={seatCylinderSrc(seat)} alt="" /><b>{seat === me ? 'You' : game.players[seat]!.name}</b><span>{basisText(dominant, basis[seat]!)}</span><strong>{gets[seat] ? `+${gets[seat]}` : '0'}</strong>
          </li>
        ))}
      </ol>
      <h3>Red cards left: {left}</h3>
      <p>{redInMarket(game) ? 'One lies in the market.' : 'None is in the market right now.'} A check comes when somebody buys a red card, when one lies at the left end of the market at the end of a turn, or when two are in the market.</p>
      <p>{lastCheckText(game)}</p>
    </Win>
  );
};

/* ------------------------------------------------------------------ regions, people, suits */

export const RegionWindow: React.FC<WindowProps & { region: RegionId }> = ({ game, me, region, onOpen, onClose }) => {
  const ruler = rulerOf(game, region);
  const name = REGION_NAME[region];
  const armies = COALITIONS.filter((side) => game.armies[region][side] > 0);
  const strengths = game.players.flatMap(({ id, name: who, loyalty, wakhan }) => {
    const tribes = tribesIn(game, region, id);
    if (!tribes) return [];
    const soldiers = wakhan ? Math.max(...COALITIONS.map((side) => game.armies[region][side])) : game.armies[region][loyalty];
    return [{ id, who: id === me ? 'You' : who, tribes, soldiers }];
  });
  const cards = game.players.flatMap(({ id, name: who, court }) => court.filter((card) => card.region === region).map((card) => ({ card, who: id === me ? 'You' : who })));
  const roads = bordersFor(game, region).filter((border) => COALITIONS.some((side) => (game.roads[border]?.[side] ?? 0) > 0));
  return (
    <Win label={name} title={name} onClose={onClose} testId="pp-region-window">
      <p className="pp-big">
        {ruler === null ? 'Nobody rules here.' : ruler === me ? 'You rule here.' : `${game.players[ruler]!.name} rules here.`}
        {ruler !== null && ` ${ruler === me ? 'You may' : 'The ruler may'} build here, and others pay ${ruler === me ? 'you' : game.players[ruler]!.name} ${rupees(tribesIn(game, region, ruler))} to play a card of ${name}.`}
      </p>
      <div className="pp-counts">
        {armies.map((side) => <span key={side}><img src={ART.blocks[side]} alt="" /><b>{game.armies[region][side]}</b>{COALITION_NAME[side]} {game.armies[region][side] === 1 ? 'army' : 'armies'}</span>)}
        {strengths.map(({ id, who, tribes }) => <span key={id}><img src={seatCylinderSrc(id)} alt="" /><b>{tribes}</b>{tribes === 1 ? 'tribe' : 'tribes'}: {who}</span>)}
        {!armies.length && !strengths.length && <span>No armies and no tribes here.</span>}
      </div>
      {strengths.length > 0 && (
        <ul>
          {strengths.map(({ id, who, tribes, soldiers }) => (
            <li key={id}><b>{who}:</b> {pieces(tribes, 'tribe')}{soldiers > 0 && ` and ${pieces(soldiers, 'army', 'armies')} of ${who === 'You' ? 'your' : 'the same'} side make ${tribes + soldiers}`}</li>
          ))}
        </ul>
      )}
      <p>To rule, you need a tribe here, and more tribes and armies of your side together than anybody else.</p>
      {roads.length > 0 && <p><b>Roads:</b> {roads.map((border) => `${roadName(border)} (${listed(COALITIONS.filter((side) => game.roads[border]![side] > 0).map((side) => `${game.roads[border]![side]} ${COALITION_NAME[side]}`))})`).join(', ')}</p>}
      {cards.length > 0 && (
        <>
          <h3>Cards of {name} in play</h3>
          <div className="pp-picks">
            {cards.map(({ card, who }) => <div key={card.id}><button type="button" onClick={() => onOpen({ kind: 'card', card })}><CardLine card={card} note={who} /></button></div>)}
          </div>
        </>
      )}
    </Win>
  );
};

export const PersonWindow: React.FC<WindowProps & { seat: number }> = ({ game, me, seat, onOpen, onClose }) => {
  const person = game.players[seat]!;
  const words = personWords(game, seat, me);
  const events = inForce(game, me).filter(({ id }) => id.endsWith(`-${seat}`));
  return (
    <Win
      label={seat === me ? 'You' : person.name} onClose={onClose} testId="pp-person-window"
      title={<><img src={seatCylinderSrc(seat)} alt="" className="pp-cyl" /> {seat === me ? 'You' : person.name} {!person.wakhan && <SideBadge side={person.loyalty} />}</>}
    >
      <p className="pp-big">{points(person.vp).replace(/^n/, 'N')} so far.</p>
      <ul>
        <li>{words.influence}</li>
        <li>{words.pieces}</li>
        <li>{words.money}</li>
        <li>{words.cards}</li>
        {words.stars && <li>{words.stars}</li>}
        {events.map(({ id, name, text }) => <li key={id}><b>{name}:</b> {text}</li>)}
      </ul>
      {person.court.length > 0 && (
        <>
          <h3>The court, from left to right</h3>
          <div className="pp-picks">
            {person.court.map((card) => <div key={card.id}><button type="button" onClick={() => onOpen({ kind: 'card', card })}><CardLine card={card} /></button></div>)}
          </div>
        </>
      )}
      {person.wakhan && isPrinted(game) && <button type="button" className="pp-btn" onClick={() => onOpen({ kind: 'wakhan' })}>How she decides</button>}
    </Win>
  );
};

const STARS: Record<Suit, string> = {
  political: 'Stars: room for more cards in your court.',
  intelligence: 'Stars: more cards may stay in your hand.',
  economic: 'Stars: rupees that nobody can tax.',
  military: 'Stars: they break a tie at the end.',
};

export const SuitWindow: React.FC<WindowProps> = ({ game, onClose }) => (
  <Win label="The favored suit" title="The favored suit" onClose={onClose} testId="pp-suit-window">
    <p className="pp-big">
      <SuitBadge suit={game.favored} /> {SUIT_NAME[game.favored]} is favored now. Cards of this suit act for free: using them costs none of your 2 actions.
      {game.favored === 'military' && ' And every card in the market costs double.'}
    </p>
    <p>Some cards change the favored suit when they are played.</p>
    <ul className="pp-suit-list">
      {SUITS.map((suit) => <li key={suit}><b style={{ color: SUIT_HEX[suit] }}>{SUIT_SYMBOL[suit]}</b> <span><b>{SUIT_NAME[suit]}.</b> {STARS[suit]}{suit === 'military' && ' While it is favored, the market costs double.'}</span></li>)}
    </ul>
  </Win>
);

export const ForceWindow: React.FC<WindowProps> = ({ game, me, onClose }) => (
  <Win label="Until the next Dominance Check" title="Until the next Dominance Check" onClose={onClose} testId="pp-force-window">
    <ul>{inForce(game, me).map(({ id, name, text }) => <li key={id}><b>{name}:</b> {text}</li>)}</ul>
  </Win>
);

/* ------------------------------------------------------------------ everything that happened, and the rules */

export const LogWindow: React.FC<Pick<WindowProps, 'game' | 'me' | 'onClose'> & { /** Number of a line that a scene is still telling. */ untold: number | null }> = ({ game, me, onClose, untold }) => {
  const lines = game.log.filter((line) => typeof line === 'string' || untold === null || line.n < untold);
  const turnOf = (line: PamirState['log'][number] | undefined) => (line && typeof line !== 'string' ? line.turn : null);
  const seats = game.players.length;
  return (
    <Win label="What happened so far" title="What happened so far" onClose={onClose} testId="pp-log">
      <ol className="pp-log">
        {lines.map((line, i) => {
          const turn = turnOf(line);
          const head = turn !== null && turn !== turnOf(lines[i - 1]) && turn > 0 ? game.players[(((game.active - ((game.turn ?? turn) - turn)) % seats) + seats) % seats] : null;
          return (
            <li key={typeof line === 'string' ? `${i}-${line}` : line.n}>
              {head && <h3>{head.id === me ? 'Your turn' : `Turn of ${head.name}`}</h3>}
              {typeof line === 'string' ? line : say(game, line.text, me)}
            </li>
          );
        })}
      </ol>
    </Win>
  );
};

const RULES: readonly { title: string; lines: readonly string[] }[] = [
  {
    title: 'Your turn',
    lines: [
      'You have 2 actions: buy a card, play a card from your hand, or use a card in front of you. You may do the same thing twice, or end your turn early.',
      'Cards of the favored suit act for free. Every card acts once a turn at most.',
      'At the end you throw away cards that are too many: 3 fit into your court, and 2 may stay in your hand. Stars on your cards allow more.',
    ],
  },
  {
    title: 'Buying',
    lines: [
      'The left column is free, every column further right costs 1 rupee more. While Military is favored, everything costs double.',
      'You put the rupees onto the cards to the left in the same row. Whoever buys such a card gets them. You cannot buy a card you have put rupees on in the same turn.',
      'A court card goes into your hand. An event works at once.',
    ],
  },
  {
    title: 'Playing a card',
    lines: [
      'It goes to the left or right end of your court, and its symbols happen from top to bottom: tribes, armies, roads, spies, 2 rupees lent by the bank, or a new favored suit.',
      'Does somebody else rule the region of the card? Then you pay them 1 rupee for each of their tribes there, or ask them to let you off.',
      'A patriot has a colored name strip. If it belongs to another side, you change sides and lose your gifts, your prizes and the patriots of the old side.',
    ],
  },
  {
    title: 'Using a card in your court',
    lines: [
      'Tax: take rupees from the market, or from players with a card in a region you rule.',
      'Gift: buy influence with your side, for 2, 4 or 6 rupees.',
      'Build: place up to 3 armies or roads where you rule, 2 rupees each.',
      'Move: armies walk along roads of your side, spies from card to card.',
      'Betray: pay 2 rupees and throw out a card that has one of your spies on it. If it shows a prize, you may keep it as influence.',
      'Battle: remove enemy pieces where your armies or spies are, but never more than you have there.',
      'Does somebody else have the most spies on your card? Then you pay them 1 rupee for each before it acts.',
    ],
  },
  {
    title: 'Ruling a region',
    lines: [
      'You need at least one tribe there, and more tribes and armies of your side together than anybody else.',
      'Did you lose your last tribe in a region? Then your political cards of that region leave your court. And without your last political card of a region, your tribes there are gone.',
    ],
  },
  {
    title: 'Dominance Checks',
    lines: [
      'A red card is scored when somebody buys it, when it lies at the left end of the market at the end of a turn, or when a second one comes into the market.',
      'Is one side at least 4 armies and roads ahead of both others? Then those who back it score by influence: 5, 3 and 1 points. All armies and roads leave the map.',
      'If not, the most pieces in play score: 3 and 1 points. Tribes, spies and gifts count.',
      'The last check counts double. Whoever is 4 points ahead after a check wins at once.',
    ],
  },
];

const SHEETS = [
  { image: PAMIR_ASSETS.refTurn, title: 'A turn, and how you win' },
  { image: PAMIR_ASSETS.refCore, title: 'Buying, playing, and the symbols' },
  { image: PAMIR_ASSETS.refActions, title: 'The six actions of cards' },
  { image: PAMIR_ASSETS.playerBoard, title: 'The board of a player' },
];

export const RulesWindow: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Win label="All the rules" title="All the rules" wide onClose={onClose} testId="pp-rules">
    {RULES.map(({ title, lines }) => (
      <section key={title}>
        <h3>{title}</h3>
        <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
      </section>
    ))}
    <h3>The sheets from the box</h3>
    {SHEETS.map(({ image, title }) => (
      <figure key={image}>
        <figcaption>{title}</figcaption>
        <div><img src={image} alt={title} loading="lazy" /></div>
      </figure>
    ))}
  </Win>
);
