import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { FS_ASSETS, LEAVES, TAGS } from './assets';
import { CAVE_DEFS, WINTER_IMAGES, facesOf } from './data';
import { cardName, fitsStep, nCards, placesFor } from './engine';
import { SIDES, gainOf, scoreForest, type ForestScore } from './scoring';
import { CardLegend, CardPicture, Leaf, Price, Tag } from './pieces';
import { PLACES, effectText, homeText, leavesText, logText, pointsWord, signed, stepsText } from './tell';
import type { CardFace, DwellerTag, FaceKey, ForestPlayer, ForestShuffleState, TreeSymbol } from './types';
import { pileOf, type Play } from './usePlay';

/** A card to look at closely. */
export type Look =
  | { zone: 'hand' | 'clearing'; key: string }
  | { zone: 'forest'; playerId: string; uid: string }
  | { zone: 'card'; id: string; face?: FaceKey };

const Sheet: React.FC<{ title: string; onClose: () => void; nav?: React.ReactNode; footer?: React.ReactNode; wide?: boolean; onKeyDown?: React.KeyboardEventHandler<HTMLDialogElement>; children: React.ReactNode }> = ({
  title, onClose, nav, footer, wide, onKeyDown, children,
}) => (
  <div className="tc-theme" data-theme="forest">
    <TableDialog label={title} onDismiss={onClose} onKeyDown={onKeyDown} className={`bgh-dialog tc-dialog fs-sheet${wide ? ' is-wide' : ''}`}>
      <header>
        <h2>{title}</h2>
        {nav}
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      <div className="fs-sheet-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </TableDialog>
  </div>
);

/** Everything that stands on a card, in plain words. */
const FaceText: React.FC<{ face: CardFace; side: FaceKey; children?: React.ReactNode }> = ({ face, side, children }) => {
  const effect = effectText(face);
  const home = side !== 'whole' && homeText(face);
  return (
    <section className="fs-face">
      <h3><Price n={face.cost} /> {face.name} <Leaf leaf={face.symbol} size={24} /></h3>
      <p className="fs-kinds">{face.tags.map((tag) => <span key={tag}><Tag tag={tag} size={20} /> {TAGS[tag].label}</span>)}{side !== 'whole' && <span>{PLACES[side]}</span>}</p>
      <ul>
        <li><b>Leaf:</b> {face.symbol} (matches {face.symbol} bonuses when you pay with it)</li>
        {home && <li>{home}</li>}
        {effect && <li><b>{face.drawsOn ? 'Helps you:' : 'When you play it:'}</b> {effect}</li>}
        {face.bonus && <li><b>Bonus:</b> pay with {leavesText(face.cost, face.symbol)}, and you also {stepsText(face.bonus)}.</li>}
        <li><b>Points:</b> {face.score}</li>
      </ul>
      {children}
    </section>
  );
};

const HALVES: Readonly<Record<FaceKey, string>> = { whole: 'whole', top: 'upper', bottom: 'lower', left: 'left', right: 'right' };

/** What a card in a forest brings right now. */
function worthText(score: ForestScore, uid: string, face: CardFace): string {
  const together = face.tags.includes('Butterfly') ? 'Butterfly' : face.name;
  if (uid in score.cards) return `Right now it brings ${score.cards[uid]} ${pointsWord(score.cards[uid])}.`;
  const n = score.sets[together] ?? 0;
  return `Right now all of them together bring ${n} ${pointsWord(n)}.`;
}

interface CardSheetProps {
  look: Look;
  state: ForestShuffleState;
  me: ForestPlayer | null;
  play: Play;
  onLook: (look: Look | null) => void;
}

export const CardSheet: React.FC<CardSheetProps> = ({ look, state, me, play, onLook }) => {
  const owner = look.zone === 'forest' ? state.players.find((p) => p.id === look.playerId) : undefined;
  const row: { look: Look; id: string; face?: FaceKey; uid?: string }[] = look.zone === 'card' ? [{ look, id: look.id, face: look.face }]
    : look.zone === 'forest' ? (owner?.forest ?? []).flatMap((tree) => [{ uid: tree.uid, defId: tree.defId, face: 'whole' as FaceKey }, ...SIDES.flatMap((side) => tree[side].map((card) => ({ ...card, face: side as FaceKey })))])
      .map(({ uid, defId, face }) => ({ look: { ...look, uid }, id: defId, face, uid }))
    : pileOf(look.zone === 'hand' ? me?.hand ?? [] : state.clearing).map(({ key, id }) => ({ look: { zone: look.zone, key }, id }));
  const at = look.zone === 'card' ? 0 : row.findIndex((r) => (look.zone === 'forest' ? r.uid === look.uid : (r.look as { key: string }).key === look.key));
  const now = row[at];
  const close = () => onLook(null);
  // Somebody else has taken it in the meantime.
  useEffect(() => { if (!now) close(); }, [!now]);
  if (!now) return null;

  const { id, face } = now;
  const go = (by: number) => onLook(row[(at + by + row.length) % row.length].look);
  const nav = row.length > 1 && (
    <span className="fs-sheet-nav">
      <button type="button" onClick={() => go(-1)} aria-label="The card before"><ChevronLeft size={24} /></button>
      <span>{at + 1} of {row.length}</span>
      <button type="button" onClick={() => go(1)} aria-label="The next card"><ChevronRight size={24} /></button>
    </span>
  );
  const onKeyDown = (e: React.KeyboardEvent) => { if (row.length > 1 && e.key.startsWith('Arrow')) go(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1); };
  const title = look.zone === 'hand' ? 'Your hand' : look.zone === 'clearing' ? 'The clearing' : owner ? (owner === me ? 'Your forest' : `${owner.name}’s forest`) : id === 'sapling' ? 'A sapling' : cardName(id);
  const { marking, step } = play;

  if (id === 'sapling') {
    return (
      <Sheet title={title} onClose={close} nav={nav} onKeyDown={onKeyDown}>
        <div className="fs-read is-sapling"><img src={FS_ASSETS.cardBack} alt="" /><div><h3>A sapling</h3><p>A card that lies face down. It counts as a tree, but not as a certain kind. Other cards can live around it.</p></div></div>
      </Sheet>
    );
  }

  const all = facesOf(id).filter(([key]) => !face || key === face);
  /** While something is free, the other half would only be in the way. */
  const fitting = look.zone === 'hand' && step?.kind === 'free-play' ? all.filter(([, card]) => fitsStep(step, card)) : [];
  const faces = fitting.length > 0 ? fitting : all;
  const [[key1], other] = faces;
  const about = faces.length < all.length ? `Only the ${HALVES[key1]} half is free now.`
    : other ? `Two in one: whoever plays this card takes the ${HALVES[key1]} or the ${HALVES[other[0]]} half of it.`
    : key1 === 'whole' && homeText(faces[0][1]);
  /** Marking comes first: this is the way to read a card before it is given away. */
  const marksHere = marking !== null && marking.zone === look.zone && 'key' in look && look.key !== play.play?.key;
  const mark = marksHere && (
    <button type="button" className="is-go" onClick={() => { play.mark(look.key); close(); }}>
      {play.marked.includes(look.key) ? 'Take the mark away' : play.play ? 'Pay with this card' : 'Mark this card'}
    </button>
  );
  const playable = look.zone === 'hand' && play.mine && !marksHere;
  const footer = mark
    || (playable && play.canPlantSapling && (
      <button type="button" className="fs-sapling" onClick={() => { play.plantSapling(look.key); close(); }}>
        <img src={FS_ASSETS.cardBack} alt="" /><span><b>Plant it as a sapling</b><small>Face down, for free, as a simple tree</small></span>
      </button>
    ))
    || (look.zone === 'clearing' && play.mine && (
      <button type="button" className="is-go" disabled={play.whyNotTake !== null} onClick={() => { play.take(id); close(); }}>{play.whyNotTake ?? 'Take this card'}</button>
    ))
    || ((look.zone === 'hand' || look.zone === 'clearing') && !play.mine && state.phase === 'playing' && <p>You can {look.zone === 'hand' ? 'play' : 'take'} it when it is your turn.</p>);

  return (
    <Sheet title={title} onClose={close} nav={nav} footer={footer || undefined} onKeyDown={onKeyDown}>
      <div className="fs-read">
        <div className="fs-read-pic">
          <CardPicture id={id} face={face} />
          {about && <p>{about}</p>}
        </div>
        <div className="fs-read-faces">
          {faces.map(([key, card]) => {
            const why = playable && look.zone === 'hand' ? play.whyNot(card, key) : null;
            const gain = playable && me && !why ? Math.max(...(key === 'whole' ? [gainOf(state, me, id, key)] : placesFor(me, key, card).map((tree) => gainOf(state, me, id, key, tree)))) : null;
            const free = step?.kind === 'free-play' || card.cost === 0;
            const lost = step?.kind === 'free-play' ? [card.effect && 'effect', card.bonus && 'bonus'].filter(Boolean).join(' and ') : '';
            return (
              <FaceText key={key} face={card} side={key}>
                {look.zone === 'forest' && owner && <p className="fs-now">{worthText(scoreForest(state).find((s) => s.playerId === owner.id)!, now.uid!, card)}</p>}
                {playable && look.zone === 'hand' && (
                  <button type="button" className="fs-play" disabled={why !== null} onClick={() => { play.start(look.key, key); close(); }}>
                    <b>{key === 'whole' ? 'Plant' : 'Play'} the {card.name}</b>
                    <small>{why ?? `${free ? 'For free' : `Pay ${nCards(card.cost)}`}${lost && `, without its ${lost}`}${gain === null ? '' : gain === 0 ? ', no points yet' : `, ${signed(gain)} ${pointsWord(gain)} right now`}`}</small>
                  </button>
                )}
              </FaceText>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
};

/** The symbols on the cards, as they are printed, and what they mean. */
const Symbols: React.FC = () => (
  <ul className="fs-symbols">
    {(Object.keys(TAGS) as DwellerTag[]).map((tag) => <li key={tag}><Tag tag={tag} size={26} /> {TAGS[tag].label}</li>)}
  </ul>
);

export const RulesSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="All the rules" onClose={onClose} wide>
    <div className="fs-rules">
      <section>
        <h3>What a card shows</h3>
        <CardLegend />
        <p><b>1</b> Its price. <b>2</b> Its leaf. <b>3</b> What kind of animal or plant it is. <b>4</b> This happens when you play it. <b>5</b> The bonus. <b>6</b> Its points at the end, beside the acorn.</p>
        <p>You need not learn any of this: tap a card, and the game tells you in words what it does.</p>
      </section>
      <section>
        <h3>Your turn</h3>
        <p>Do one of these two things:</p>
        <ul>
          <li><b>Take two cards.</b> Each of them comes from the deck or from the open cards in the clearing. Your hand can hold 10 cards. If you have 9, you take only one.</li>
          <li><b>Play one card</b> from your hand, and pay for it.</li>
        </ul>
      </section>
      <section>
        <h3>How you pay</h3>
        <p>The price says how many other cards from your hand a card costs. They go to the clearing. From there, anybody can take them.</p>
      </section>
      <section>
        <h3>Trees, and who lives there</h3>
        <p>A tree has four places: on top, under it, at its left and at its right. A card with two halves goes where its half belongs, and only this half counts. There is one card in each place. Hares, toads and butterflies above a Stinging Nettle can share one.</p>
        <p>Instead of playing a card, you can plant any card as a <b>sapling</b>, face down. That is free. A sapling counts as a tree, but not as a certain kind.</p>
      </section>
      <section>
        <h3>Effect and bonus</h3>
        <p>An <b>effect</b> happens when you play the card. Others help you from then on, such as mushrooms and shrubs.</p>
        <p>The <b>bonus</b> stands behind the colored arrow. You get it if all the cards you pay with have the leaf of the card you play. A card with two leaves counts as both.</p>
        <p>A card that you play for free thanks to another one has no effect and no bonus. Its points count.</p>
      </section>
      <section>
        <h3>The clearing</h3>
        <p>Whenever somebody plants a tree or a sapling, a new card comes from the deck into the clearing. If 10 cards or more lie there at the end of a turn, all of them leave the game.</p>
      </section>
      <section>
        <h3>The cave</h3>
        <p>Some cards let you put others into your cave. At the end, each card in it is a point.</p>
      </section>
      <section>
        <h3>Winter</h3>
        <p>Three winter cards lie in the last third of the deck. When the third one comes up, the game is over at once, even in the middle of a turn. The most points win.</p>
      </section>
      <section>
        <h3>If you play with more cards</h3>
        <p><b>The Alps</b> bring two new trees, the European Larch and the Stone Pine, and animals from the mountains.</p>
        <p><b>The woodland edge</b> brings shrubs. Cards live around them as around a tree, but they do not count as trees, and no card comes into the clearing for them.</p>
        <p><b>Special caves:</b> every cave has a rule of its own.</p>
      </section>
      <section className="is-wide">
        <h3>The symbols</h3>
        <Symbols />
        <h3>The leaves</h3>
        <ul className="fs-symbols">{(Object.keys(LEAVES) as TreeSymbol[]).map((leaf) => <li key={leaf}><Leaf leaf={leaf} size={28} /> {leaf}</li>)}</ul>
      </section>
    </div>
  </Sheet>
);

/** Everything that happened, the newest first. */
export const LogSheet: React.FC<{ state: ForestShuffleState; youId: string | null; onLook: (look: Look) => void; onClose: () => void }> = ({ state, youId, onLook, onClose }) => (
  <Sheet title="What happened" onClose={onClose}>
    <ol className="fs-log">
      {[...state.log].reverse().map((entry) => (
        <li key={entry.id}>
          {entry.cards && (
            <button type="button" onClick={() => onLook({ zone: 'card', id: entry.cards![0], face: entry.face })} aria-label={`Look at ${cardName(entry.cards[0])}`}>
              <CardPicture id={entry.cards[0]} face={entry.face} />
            </button>
          )}
          <span>{logText(entry, youId)}</span>
        </li>
      ))}
    </ol>
  </Sheet>
);

export const WinterSheet: React.FC<{ state: ForestShuffleState; onClose: () => void }> = ({ state: { winterCount, deck }, onClose }) => (
  <Sheet title="Winter" onClose={onClose}>
    <div className="fs-winter">
      {WINTER_IMAGES.map((image, i) => <img key={image} src={i < winterCount ? image : FS_ASSETS.cardBack} alt="" data-off={i >= winterCount || undefined} />)}
    </div>
    {winterCount < 3 ? (
      <>
        <p>{winterCount === 0 ? 'No winter card has come up yet.' : `${winterCount} of 3 winter cards ${winterCount === 1 ? 'has' : 'have'} come up.`} When the third one does, the game is over at once.</p>
        <p>{winterCount === 0 ? `All three lie in the last third of the deck. It has ${nCards(deck.length)} left.` : `The ${winterCount === 1 ? 'other two are' : 'last one is'} somewhere in the ${nCards(deck.length)} that are left.`}</p>
      </>
    ) : <p>All three winter cards have come up, so the game is over.</p>}
  </Sheet>
);

export const CaveSheet: React.FC<{ player: ForestPlayer; mine: boolean; points: number; onClose: () => void }> = ({ player, mine, points, onClose }) => {
  const cave = CAVE_DEFS.find((c) => c.id === player.caveId) ?? CAVE_DEFS[0];
  return (
    <Sheet title={mine ? 'Your cave' : `${player.name}’s cave`} onClose={onClose}>
      <img className="fs-cave-pic" src={cave.image} alt="" />
      {cave.id !== 'standard' && <h3>{cave.name}</h3>}
      <p>{cave.text}</p>
      <p>Right now: {nCards(player.caveCards.length)}, {points} {pointsWord(points)}. Some cards let you put others in there.</p>
    </Sheet>
  );
};
