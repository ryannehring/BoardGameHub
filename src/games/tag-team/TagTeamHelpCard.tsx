import React, { useState } from 'react';
import { ArrowLeft, ArrowLeftRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { ALL_FIGHT_CARDS, FIGHTERS } from './fighters';
import { MERLIN_TREE } from './merlinTree';
import { CARD_SIGNS, faceName, SignIcon, SIGNS, TOKEN_SIGNS, type SignId, type TokenId } from './signs';
import type { FightCardDef, FighterId, FighterRuntimeState, HealthTrackIcon } from './types';

export type HelpTarget =
  /** `now`: how this fighter stands at the table. `back`: the other side of the board first. */
  | { kind: 'fighter'; id: FighterId; now?: FighterRuntimeState; back?: boolean }
  | { kind: 'card'; id: string; flipped?: boolean }
  | { kind: 'sign'; id: SignId }
  | { kind: 'rules' }
  | { kind: 'signs' };

const TAG_SIGNS: Partial<Record<FightCardDef['tags'][number], SignId>> = {
  attack: 'attack', block: 'block', heal: 'heal', power: 'power', direct: 'direct', cancel: 'cancel',
};

const TRACK_WORDS: Record<HealthTrackIcon, string> = {
  power_1: '1 Power, whenever the health passes this space or stops on it',
  flip_serpent: 'the Serpent token is turned over',
  unleash_scheme: 'one of the hidden Schemes is played',
  stop: 'a Stop: in this turn the health does not move any further',
};

const RULES: readonly { title: string; text: string }[] = [
  { title: 'What wins', text: 'Knock out one fighter of the other team. If both teams lose a fighter in the same turn, it is a draw — unless one fighter has five Aflame! tokens, in which case that team loses.' },
  { title: 'A round', text: 'First you fight, then you both add one new card. In the first round everybody has two cards, in the second three, and so on.' },
  { title: 'The fight', text: 'Both teams turn over their next card at the same time. The fighter on the card is in the ring now, the other one is the partner. Do everything on both cards, then turn over the next two, until all cards are played.' },
  { title: 'All at once', text: 'Both cards count together. Attacks use the Power a fighter had at the start of the turn. Loss and healing are added up, and then the health marker moves once.' },
  { title: 'The health track', text: 'Some spaces have a sign. It counts whenever the marker lands on it or passes it, up or down. A Stop holds the marker for the rest of the turn.' },
  { title: 'A new card', text: 'You draw three cards. Keep one in secret, and put it anywhere in your row. The other two go to the bottom of your pile. Never shuffle your row, and never change the order of the cards in it.' },
  { title: 'A bonus at once', text: 'Some cards say “Instant Bonus”. It counts as soon as both new cards are in, and the card itself stays secret.' },
  { title: 'No cards left', text: 'When somebody cannot draw three new cards any more, the match ends in a draw.' },
];

const SignLine: React.FC<{ id: SignId }> = ({ id }) => (
  <li className="tt-sign-line"><SignIcon id={id} /><p><b>{SIGNS[id].name}</b> {SIGNS[id].text}</p></li>
);

const signIds = (list: object, legacy: boolean) => (Object.keys(list) as SignId[]).filter((id) => Boolean(SIGNS[id].legacy) === legacy);

const CardPage: React.FC<{ card: FightCardDef; flipped?: boolean; onOpen: (next: HelpTarget) => void }> = ({ card, flipped, onOpen }) => {
  const fighter = FIGHTERS[card.fighterId];
  const signs = card.tags.flatMap((tag) => TAG_SIGNS[tag] ?? []);
  return (
    <div className="tt-help-cols">
      <img className={`tt-help-card${flipped ? ' is-flipped' : ''}`} src={card.imageUrl} alt="" />
      <div className="tt-help-text">
        <p>{card.isStartingCard ? 'The starting card' : `${card.copies === 1 ? 'One card' : `${card.copies} cards`}`} of <b>{fighter.name}</b></p>
        <p className="tt-help-main">{flipped && card.flippedDescription ? card.flippedDescription : card.description}</p>
        {!flipped && card.flippedDescription && <p>After it has blocked an attack, it is turned around. {card.flippedDescription}</p>}
        {card.instantBonus && <p>Bonus as soon as you add it: <b>{card.instantBonus.label}</b></p>}
        {signs.length > 0 && <ul>{signs.map((id) => <SignLine key={id} id={id} />)}</ul>}
        <button type="button" onClick={() => onOpen({ kind: 'fighter', id: card.fighterId })}>All about {fighter.name}</button>
      </div>
    </div>
  );
};

const FighterPage: React.FC<{ target: Extract<HelpTarget, { kind: 'fighter' }>; onOpen: (next: HelpTarget) => void }> = ({ target, onOpen }) => {
  const { id, now } = target;
  const fighter = FIGHTERS[id];
  const backUrl = id === 'bodvar' ? '/assets/tag-team/boards/bodvar_board-back.webp' : fighter.boardBackUrl;
  const [back, setBack] = useState(Boolean(target.back));
  const [large, setLarge] = useState(false);
  const track = Object.entries(fighter.healthTrackIcons).sort((a, b) => Number(b[0]) - Number(a[0]));
  const markers = id === 'merlin' && back ? now?.treeMarkers ?? [] : [];
  return (
    <div className={`tt-help-cols${large ? ' is-large' : ''}`}>
      <div className="tt-help-board">
        <span className="tt-tree-art">
          <img src={back && backUrl ? backUrl : fighter.boardUrl} alt={`The board of ${fighter.name}`} />
          {markers.map((nodeId, i) => {
            const node = MERLIN_TREE.find((n) => n.id === nodeId);
            return node && <span key={i} className={`tt-tree-marker${i === now?.treeActive ? ' is-active' : ''}`} style={{ left: `${node.x}%`, top: `${node.y}%` }} />;
          })}
        </span>
        <button type="button" className="tt-help-zoom" onClick={() => setLarge(!large)}>{large ? <><ZoomOut size={16} /> Smaller</> : <><ZoomIn size={16} /> Larger</>}</button>
        {backUrl && (
          <button type="button" onClick={() => setBack(!back)}>
            <ArrowLeftRight size={16} /> {back ? 'The front' : id === 'merlin' ? 'His tree' : id === 'bodvar' ? 'As the bear' : 'The other side'}
          </button>
        )}
      </div>
      <div className="tt-help-text">
        <p>{fighter.nickname}. Difficulty {fighter.complexity} of 5.</p>
        <p className="tt-help-main">{fighter.plain}</p>
        <ul className="tt-help-facts">
          <li><SignIcon id="heal" /> {now ? `${now.hp} of ${now.maxHp} health` : id === 'the-fey-folk' ? '3, 4 and 5 health' : `${fighter.maxHp} health`}</li>
          <li><SignIcon id="power" /> {now ? `${now.power} Power` : `Starts with ${fighter.startingPower} Power`}</li>
        </ul>
        <p>{fighter.specialSummary}</p>
        {track.length > 0 && (
          <>
            <h3>On the health track</h3>
            <ul className="tt-help-track">{track.map(([space, icon]) => <li key={space}><b>{space}</b> {TRACK_WORDS[icon]}</li>)}</ul>
          </>
        )}
        <h3>All 10 cards</h3>
        <div className="tt-help-cards">
          {fighter.cards.map((card) => (
            <button key={card.id} type="button" onClick={() => onOpen({ kind: 'card', id: card.id })}>
              <img src={card.imageUrl} alt="" loading="lazy" />
              <span><b>{card.name}</b><small>{card.isStartingCard ? 'Starting card' : `${card.copies}×`}</small></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const titleOf = (target: HelpTarget): string => {
  switch (target.kind) {
    case 'fighter': return target.now ? faceName(target.now) : FIGHTERS[target.id].name;
    case 'card': return ALL_FIGHT_CARDS[target.id].name;
    case 'sign': return SIGNS[target.id].name;
    case 'rules': return 'All the rules';
    case 'signs': return 'Signs and tokens';
  }
};

/** Everything somebody can look up: a fighter, a card, a sign, or the rules. From each there is a way to the others. */
export const TagTeamHelpCard: React.FC<{ target: HelpTarget; onClose: () => void }> = ({ target: first, onClose }) => {
  const [trail, setTrail] = useState([first]);
  const target = trail[trail.length - 1];
  const open = (next: HelpTarget) => setTrail([...trail, next]);
  const title = titleOf(target);
  const wide = target.kind === 'fighter' || target.kind === 'card';
  return (
    <div className="tc-theme" data-theme="arena">
      <TableDialog label={title} onDismiss={onClose} maxWidth={wide ? 860 : 640} className="bgh-dialog tc-dialog tt-help">
        <header>
          {trail.length > 1 && <button type="button" className="tc-close" onClick={() => setTrail(trail.slice(0, -1))} aria-label="Back"><ArrowLeft size={22} /></button>}
          <h2>{title}</h2>
          <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
        </header>
        {target.kind === 'card' && <CardPage key={target.id} card={ALL_FIGHT_CARDS[target.id]} flipped={target.flipped} onOpen={open} />}
        {target.kind === 'fighter' && <FighterPage key={target.id} target={target} onOpen={open} />}
        {target.kind === 'sign' && (
          <>
            <ul><SignLine id={target.id} /></ul>
            <footer><button type="button" onClick={() => open({ kind: 'signs' })}>All signs and tokens</button></footer>
          </>
        )}
        {target.kind === 'rules' && (
          <>
            <ol className="tt-rules">{RULES.map((rule) => <li key={rule.title}><b>{rule.title}</b> {rule.text}</li>)}</ol>
            <footer><button type="button" onClick={() => open({ kind: 'signs' })}>Signs and tokens</button></footer>
          </>
        )}
        {target.kind === 'signs' && (
          <>
            <h3>On the cards</h3>
            <ul>{signIds(CARD_SIGNS, false).map((id) => <SignLine key={id} id={id} />)}</ul>
            <h3>Tokens and tracks</h3>
            <ul>{signIds(TOKEN_SIGNS, false).map((id) => <SignLine key={id} id={id as TokenId} />)}</ul>
            <h3>Only with Arthur’s Legacy</h3>
            <ul>{[...signIds(CARD_SIGNS, true), ...signIds(TOKEN_SIGNS, true)].map((id) => <SignLine key={id} id={id} />)}</ul>
          </>
        )}
      </TableDialog>
    </div>
  );
};
