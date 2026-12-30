import React, { useEffect, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { listNames } from '../../../hub/words';
import {
  FEAR_TILE_URL,
  IDOL_BACK_URL,
  assistantUrl,
  bonusUrl,
  cardImageUrl,
  guardianUrl,
  idolUrl,
  researchTokenUrl,
  siteTileUrl,
  templeTileUrl,
} from '../assets';
import { BONUS_EFFECT, DISCOVER_COST, IDOL_SLOT_OPTIONS, TEMPLE_POINTS, TEMPLE_STACKS, boardSide, researchSpace } from '../data/board';
import { cardDef } from '../data/cards';
import {
  assistantDef,
  bagTotal,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  cardTravel,
  discountBag,
  freeSpaces,
  guardianDef,
  isDiscovered,
  pendingSummary,
  researchOptions,
  siteName,
  templeTileCost,
} from '../engine/arnakEngine';
import {
  bookWaits,
  choicePlace,
  priceNow,
  whyCardDoesNothing,
  whyNotBuy,
  whyNotResearch,
  whyNotSite,
  whyNotTemple,
  whyNothing,
  whyStepGivesNothing,
} from '../engine/hints';
import { either, siteGives } from '../engine/words';
import type {
  AnswerValue,
  ArnakAction,
  ArnakState,
  BonusType,
  Effect,
  PlayerState,
  ResearchSpaceId,
  SiteState,
  TravelIcon,
} from '../types';
import { Level0SiteArt } from './ArnakBoard';
import { AstrolabeRingsSvg, Cost, TravelChip, glyphs, plural } from './ArnakPieces';
import type { SiteAction } from './useBoardMoves';

/* The windows of the game: on a phone they come up from the bottom, on a big screen they stand in the middle. */

export const Sheet: React.FC<{
  title: string;
  kicker?: string;
  text?: string;
  art?: React.ReactNode;
  /** Cards get a large picture above the text; everything else a thumbnail beside it. */
  card?: boolean;
  /** Why the button below cannot be used, or what to know before it is. */
  lock?: string | null;
  actions?: React.ReactNode;
  onClose?: () => void;
  /** A choice cannot be closed, only put aside for a look at the table. */
  onPeek?: () => void;
  children?: React.ReactNode;
}> = ({ title, kicker, text, art, card, lock, actions, onClose, onPeek, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="arnak-sheet-back" onClick={onClose}>
      <AstrolabeRingsSvg />
      <div
        ref={ref}
        className={`arnak-sheet arnak-folio${card ? ' is-card' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="arnak-sheet-head">
          <div>
            {kicker && <small>{kicker}</small>}
            <h3>{title}</h3>
            {text && <p>{text}</p>}
          </div>
          {onPeek && (
            <button type="button" className="arnak-sheet-x" onClick={onPeek}>
              <Eye size={17} /> Peek Board
            </button>
          )}
          {onClose && (
            <button type="button" className="arnak-sheet-x" onClick={onClose} aria-label={`Close ${title}`}>
              <X size={20} />
            </button>
          )}
        </div>
        <div className="arnak-sheet-main">
          {art && <div className="arnak-sheet-art">{art}</div>}
          <div className="arnak-sheet-body">{children}</div>
        </div>
        {(lock || actions) && (
          <div className="arnak-sheet-foot">
            {lock && <div className="arnak-lock">{lock}</div>}
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Cards

/** Two words of the game that nobody can guess. */
const WORDS: [RegExp, string][] = [
  [/exile/i, 'An exiled card leaves the game for good. That is best for Fear, and for the cards you started with.'],
  [/used? up/i, 'A card that is used up does nothing, and comes back later like a played one.'],
];

/** What a card does, and what else it is good for. */
export const CardFacts: React.FC<{ id: string; owner: PlayerState }> = ({ id, owner }) => {
  const d = cardDef(id);
  const way = cardTravel(owner, id);
  return (
    <>
      <p>{d.text}</p>
      {d.kind !== 'fear' && WORDS.map(([word, means]) => word.test(d.text) && <p key={means} className="arnak-muted">{means}</p>)}
      <p className="arnak-muted">
        {way.length > 0 && d.kind !== 'fear' && `Or it pays ${glyphs(way)} on a way, instead of being played. `}
        {d.points !== 0 && `${d.points > 0 ? 'Worth' : 'Minus'} ${plural(Math.abs(d.points), 'point')} at the end.`}
      </p>
    </>
  );
};

export const CardSheet: React.FC<{ id: string; owner: PlayerState; onClose: () => void }> = ({ id, owner, onClose }) => (
  <Sheet
    title={cardDef(id).name}
    card
    art={<img src={cardImageUrl(id, owner.color)} alt={cardDef(id).name} draggable={false} />}
    onClose={onClose}
  >
    <CardFacts id={id} owner={owner} />
  </Sheet>
);

interface TableSheetProps {
  state: ArnakState;
  canAct: boolean;
  /** Why nothing can be done while it is not this player's turn. */
  waiting: string;
  onClose: () => void;
}

interface ActSheetProps extends TableSheetProps {
  /** The seat whose hand, markers and resources count here. */
  seat: number;
  onAct: (a: ArnakAction) => void;
}

/** A card from the hand, with what playing it does now. */
export const HandSheet: React.FC<ActSheetProps & { uid: string; /** Passing asks first, as everywhere. */ onPass: (uid: string) => void }> = ({
  state, seat, canAct, waiting, onAct, onClose, onPass, uid,
}) => {
  const me = state.players[seat];
  const card = me.hand.find((c) => c.uid === uid);
  if (!card) return null;
  const d = cardDef(card.id);
  const busy = canAct ? (state.pending ? 'Finish your current choice first.' : null) : waiting;
  const lock = busy ?? canPlayCard(state, seat, uid);
  const nothing = lock ? null : whyCardDoesNothing(state, seat, uid);
  const close = (then: () => void) => () => {
    onClose();
    then();
  };
  return (
    <Sheet
      title={d.name}
      kicker={d.kind === 'fear' ? undefined : d.free ? '⚡ Free, on top of your action' : 'Playing it is your action'}
      card
      art={<img src={cardImageUrl(card.id, me.color)} alt={d.name} draggable={false} />}
      onClose={onClose}
      lock={d.kind === 'fear' ? null : lock ?? (nothing && `It would do nothing now. ${nothing}`)}
      actions={
        d.kind !== 'fear' && (
          <>
            <button
              type="button"
              className={`arnak-btn ${nothing ? 'ghost' : 'emerald'}`}
              disabled={lock !== null}
              onClick={close(() => onAct({ t: 'playCard', uid, alt: false }))}
            >
              {nothing ? 'Play it anyway' : d.exileSelf ? 'Play it, then it is gone' : 'Play this card'}
              {d.kind === 'artifact' && <Cost bag={{ tablet: 1 }} />}
            </button>
            {d.passAlt && (
              <button
                type="button"
                className="arnak-btn primary"
                disabled={busy !== null || canPlayCard(state, seat, uid, true) !== null}
                onClick={close(() => onPass(uid))}
              >
                Pass for this round with it
              </button>
            )}
          </>
        )
      }
    >
      <CardFacts id={card.id} owner={me} />
    </Sheet>
  );
};

/** A card of the row, or the top one of a deck when an effect shows it. */
export const BuySheet: React.FC<ActSheetProps & { slot: number | 'top' }> = ({ state, seat, canAct, waiting, onAct, onClose, slot }) => {
  const pend = state.pending;
  const id = slot === 'top' ? (pend?.type === 'buy' ? pend.topCard : null) : state.board.cardRow[slot];
  if (!id) return null;
  const me = state.players[seat];
  const d = cardDef(id);
  const cost = canAct ? priceNow(state, id) : cardPrice(id, 0);
  const lock = canAct ? whyNotBuy(state, id) : waiting;
  return (
    <Sheet
      title={d.name}
      kicker={d.kind === 'artifact' ? 'Artifact: you can use it at once, for free' : 'Item: it goes under your deck, for the next round'}
      card
      art={<img src={cardImageUrl(id)} alt={d.name} draggable={false} />}
      onClose={onClose}
      lock={lock}
      actions={
        <button
          type="button"
          className="arnak-btn emerald"
          disabled={lock !== null}
          onClick={() => {
            onClose();
            onAct(pend?.type === 'buy' ? { t: 'answer', value: { kind: 'buy', slot } } : { t: 'buy', slot: slot as number });
          }}
        >
          {bagTotal(cost) ? <>Buy it for <Cost bag={cost} /></> : 'Take it for free'}
        </button>
      }
    >
      <CardFacts id={id} owner={me} />
    </Sheet>
  );
};

// ---------------------------------------------------------------- Sites

/** The picture of a site, or the idols that wait on it. */
export const SiteArt: React.FC<{ site: SiteState }> = ({ site }) =>
  site.level === 0 ? (
    <Level0SiteArt index={site.index} />
  ) : site.tile ? (
    <img src={siteTileUrl(site.tile)} alt="" draggable={false} />
  ) : (
    <>
      {site.idols.map((idol, i) => (
        <img key={i} className="is-idol" src={i ? IDOL_BACK_URL : idolUrl(idol)} alt="" draggable={false} />
      ))}
    </>
  );

export const SiteSheet: React.FC<TableSheetProps & { you: number | null; index: number; actions: SiteAction[] }> = ({
  state, you, canAct, waiting, onClose, index, actions,
}) => {
  const site = state.board.sites[index];
  const g = site.guardian ? guardianDef(site.guardian) : null;
  const found = isDiscovered(site);
  const here = [...new Set(site.spaces.flatMap((o) => (o ? [o.player < 0 ? 'the rival' : o.player === you ? 'you' : state.players[o.player].name] : [])))];
  const ways = freeSpaces(site).map((space) => glyphs(boardSide(state).sites[index].spaces[space]));
  return (
    <Sheet
      title={found ? siteName(site) : `Undiscovered site, level ${site.level}`}
      onClose={onClose}
      lock={actions.length ? null : canAct ? whyNotSite(state, index) : waiting}
      art={
        <>
          <SiteArt site={site} />
          {g && <img src={guardianUrl(g.id)} alt={g.name} draggable={false} />}
        </>
      }
      actions={actions.map((a, i) => (
        <button
          key={i}
          type="button"
          className={`arnak-btn ${i ? 'primary' : 'emerald'}`}
          onClick={() => {
            onClose();
            a.run();
          }}
        >
          {a.label}
        </button>
      ))}
    >
      <p>{siteGives(site)}</p>
      <p className="arnak-muted">
        {ways.length > 0 && `The way there costs ${ways.join(' or ')}${found ? '' : `, and ${DISCOVER_COST[site.level as 1 | 2]} compasses`}. `}
        {here.length > 0 && `Here now: ${listNames(here)}.`}
      </p>
      {g && (
        <p>
          The <strong>{g.name}</strong> guards this site. Overcoming it costs {bagTotal(g.cost) > 0 && <Cost bag={g.cost} />} {glyphs(g.travel)}
          {g.useUp && ' and a card to use up'}. It brings 5 points, and a bonus to use once: {g.boonText.toLowerCase()}. Whoever still stands beside it
          when the round ends gets a Fear card.
        </p>
      )}
    </Sheet>
  );
};

// ---------------------------------------------------------------- Choices

/** Every choice that is not made on the board: tap to pick, read it, then confirm. */
export const ChoiceSheet: React.FC<{
  state: ArnakState;
  onAnswer: (v: AnswerValue) => void;
  onPayTravel: (icons: TravelIcon[]) => void;
}> = ({ state, onAnswer, onPayTravel }) => {
  const [sel, setSel] = useState<string | number | null>(null);
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && !isTypingInInput(e) && !e.ctrlKey && !e.metaKey && !e.altKey) setPeek((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const pi = state.turn.player;
  const player = state.players[pi];
  const pend = state.pending;
  if (!pend || choicePlace(pend)) return null;

  if (peek) {
    return (
      <button type="button" className="arnak-btn emerald arnak-peekbar" onClick={() => setPeek(false)}>
        Return to Choice
      </button>
    );
  }

  const skip = (label = 'Skip') => (
    <button type="button" className="arnak-btn ghost" onClick={() => onAnswer({ kind: 'skip' })}>
      {label}
    </button>
  );

  interface Option { label: string; effects: readonly Effect[]; answer: AnswerValue; img?: string; off?: boolean; done?: boolean }
  /** One button for each option. What would give nothing says why, and can only be taken when nothing helps. */
  const optionList = (options: Option[]) => {
    const why = options.map((o) => (o.done ? null : whyNothing(state, pi, o.effects)));
    const anyHelps = options.some((o, i) => !o.done && !o.off && !why[i]);
    return (
      <div className="arnak-options">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            className="arnak-btn primary"
            disabled={o.off || o.done || (anyHelps && Boolean(why[i]))}
            onClick={() => onAnswer(o.answer)}
          >
            {o.img && <img src={o.img} alt="" width={34} height={34} />}
            <span>
              {o.done ? `✓ ${o.label}` : o.label}
              {why[i] && <small>{why[i]}</small>}
            </span>
          </button>
        ))}
      </div>
    );
  };
  const bonuses = (tiles: readonly (BonusType | null)[]) =>
    optionList(
      tiles.flatMap((b, index) =>
        b ? [{ label: BONUS_EFFECT[b].text, effects: BONUS_EFFECT[b].effect, answer: { kind: 'bonus', index }, img: bonusUrl(b) }] : []
      )
    );

  let title = 'Your choice';
  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;
  let lock: string | null = null;

  if (pend.type === 'option') {
    title = pend.pick > 1 ? `Choose ${pend.pick}` : pend.options.length > 1 ? 'Choose one' : 'Do you want this?';
    body = optionList(
      pend.options.map((o, index) => ({
        label: o.label,
        effects: o.effects,
        answer: { kind: 'option', index },
        off: o.disabled,
        done: (pend.picked ?? []).includes(index),
      }))
    );
    foot = pend.skippable ? skip() : null;
  } else if (pend.type === 'idolSlotEffect') {
    title = 'Idol reward';
    body = optionList(IDOL_SLOT_OPTIONS.map((o, index) => ({ label: o.label, effects: o.effect, answer: { kind: 'option', index } })));
  } else if (pend.type === 'lostTempleBonus') {
    title = 'The Lost Temple';
    body = bonuses(state.board.lostTempleBonus);
  } else if (pend.type === 'researchBonusChoice') {
    title = 'Bonus tile';
    body = bonuses(state.board.rowBonus ?? []);
  } else if (pend.type === 'selectCard') {
    const verb = { exile: 'Exile', useUp: 'Use up', keep: 'Keep', topReturn: 'Put back' }[pend.purpose];
    title = { exile: 'Exile a card', useUp: 'Use up a card', keep: 'Keep a card', topReturn: 'Put a card back' }[pend.purpose];
    const groups = [
      { label: 'The cards you drew', cards: pend.from.includes('drawn') ? pend.drawn ?? [] : [] },
      { label: 'In your hand', cards: pend.from.includes('hand') ? player.hand : [] },
      { label: 'Played this round', cards: pend.from.includes('play') ? player.play : [] },
    ].filter((g) => g.cards.length);
    const picked = groups.flatMap((g) => g.cards).find((c) => c.uid === sel);
    const def = picked && cardDef(picked.id);
    body = groups.map((g) => (
      <div key={g.label}>
        <div className="arnak-field-label">{g.label}</div>
        <div className="arnak-pick">
          {g.cards.map((c) => (
            <button
              key={c.uid}
              type="button"
              className={sel === c.uid ? 'on' : ''}
              aria-pressed={sel === c.uid}
              aria-label={cardDef(c.id).name}
              onClick={() => setSel(c.uid)}
            >
              <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
            </button>
          ))}
        </div>
      </div>
    ));
    foot = (
      <>
        <div className="arnak-picked">
          {def ? (
            <>
              <strong>{def.name}</strong>
              {def.points !== 0 && ` (${def.points > 0 ? '' : 'minus '}${plural(Math.abs(def.points), 'point')})`}. {def.text}
            </>
          ) : (
            'Tap a card to read it.'
          )}
        </div>
        <button type="button" className="arnak-btn emerald" disabled={!picked} onClick={() => picked && onAnswer({ kind: 'card', uid: picked.uid })}>
          {def ? `${verb} ${def.name}` : `${verb}…`}
        </button>
        {pend.allowFearTile && player.fearTiles > 0 && (
          <button type="button" className="arnak-btn teal" onClick={() => onAnswer({ kind: 'fearTile' })}>
            <img src={FEAR_TILE_URL} alt="" width={18} height={18} /> Exile a Fear tile (2 points back)
          </button>
        )}
        {pend.optional && skip(pend.purpose === 'topReturn' ? 'Put none back' : 'Skip')}
      </>
    );
  } else if (pend.type === 'pickAssistant' || pend.type === 'pickOwnAssistant' || pend.type === 'rescueAssistant') {
    const own = pend.type === 'pickOwnAssistant';
    const purpose = pend.type === 'rescueAssistant' ? 'rescue' : pend.purpose;
    const rows = own
      ? player.assistants.map((a, i) => ({ i, id: a.id, gold: a.gold, exhausted: a.exhausted }))
      : pend.type === 'rescueAssistant'
      ? (state.board.rescueStack ?? []).map((id, i) => ({ i, id, gold: false, exhausted: true }))
      : state.board.assistantStacks.flatMap((st, i) => (st[0] ? [{ i, id: st[0], gold: purpose === 'goldEffect', exhausted: false }] : []));
    const [before, behind] = {
      gain: ['Take the', ''],
      silverEffect: ['Use the', ''],
      goldEffect: ['Use the', ''],
      swapIn: ['Take the', ''],
      upgrade: ['Turn the', ' to gold'],
      refresh: ['Make the', ' ready again'],
      swapOut: ['Give away the', ''],
      rescue: ['Rescue the', ''],
    }[purpose];
    title = 'Pick an assistant';
    const chosen = rows.find((r) => r.i === sel);
    body = (
      <div className="arnak-options">
        {rows.map((r) => {
          const d = assistantDef(r.id);
          const off = !own ? null : purpose === 'upgrade' && r.gold ? 'Gold already' : purpose === 'refresh' && !r.exhausted ? 'Not used yet' : null;
          return (
            <button
              key={r.i}
              type="button"
              className={`arnak-row${sel === r.i ? ' on' : ''}`}
              aria-pressed={sel === r.i}
              disabled={Boolean(off)}
              onClick={() => setSel(r.i)}
            >
              <img src={assistantUrl(r.id, r.gold)} alt="" draggable={false} />
              <span>
                <strong>{d.name}</strong>
                {off && <em> {off}</em>}
                <br />
                {either((r.gold ? d.gold : d.silver).labels)}
                {!r.gold && !off && purpose !== 'silverEffect' && <small>Later, in gold: {either(d.gold.labels)}</small>}
              </span>
            </button>
          );
        })}
      </div>
    );
    foot = (
      <>
        <button type="button" className="arnak-btn emerald" disabled={!chosen} onClick={() => chosen && onAnswer({ kind: 'assistant', index: chosen.i })}>
          {chosen ? `${before} ${assistantDef(chosen.id).name}${behind}` : `${before}…`}
        </button>
        {(own || (purpose !== 'gain' && purpose !== 'rescue')) && skip()}
      </>
    );
  } else if (pend.type === 'payTravel') {
    title = 'Pay the way';
    body = (
      <div className="arnak-inline">
        It costs
        {pend.icons.map((ic, i) => (
          <TravelChip key={i} icon={ic} />
        ))}
      </div>
    );
    foot = (
      <>
        <button type="button" className="arnak-btn emerald" onClick={() => onPayTravel(pend.icons)}>
          Choose how to pay
        </button>
        {skip()}
      </>
    );
  } else if (pend.type === 'artifactEffect') {
    const def = cardDef(pend.card.id);
    title = def.name;
    body = (
      <div className="arnak-artifact">
        <img src={cardImageUrl(pend.card.id)} alt={def.name} draggable={false} />
        <p>{def.text}</p>
      </div>
    );
    lock = whyNothing(state, pi, def.effect);
    foot = (
      <>
        <button type="button" className={`arnak-btn ${lock ? 'ghost' : 'emerald'}`} onClick={() => onAnswer({ kind: 'option', index: 0 })}>
          {lock ? 'Use it anyway' : 'Use it now, for free'}
        </button>
        {skip('Do not use it')}
      </>
    );
  } else {
    foot = skip('Continue');
  }

  return (
    <Sheet title={title} text={pendingSummary(pend)} lock={lock} actions={foot} onPeek={() => setPeek(true)}>
      {body}
    </Sheet>
  );
};

// ---------------------------------------------------------------- The research track

export const ResearchSheet: React.FC<ActSheetProps & { dest: ResearchSpaceId }> = ({ state, seat, canAct, waiting, onAct, onClose, dest }) => {
  const me = state.players[seat];
  const pend = state.pending;
  const side = boardSide(state);
  const def = researchSpace(side, dest);
  const row = side.rows[def.row];
  const bonus = state.board.researchBonus[dest];
  const lock = canAct ? whyNotResearch(state, dest) : waiting;
  const effect = pend?.type === 'research' ? pend : null;
  const steps = canAct ? researchOptions(state, me, effect?.token).filter((o) => o.dest === dest) : [];
  const moves = !canAct || (pend && !effect) || (!pend && state.turn.mainDone)
    ? []
    : steps.flatMap((o) =>
        (effect?.discounts.length ? effect.discounts : [{}]).map((d, discount) => ({ o, discount, cost: effect?.free ? {} : discountBag(o.cost, d) }))
      );
  const gives = (token: 'glass' | 'book') => {
    const move = moves.find((m) => m.o.token === token);
    const why = move && whyStepGivesNothing(state, seat, token, dest, move.cost);
    return (
      <p>
        <img className="arnak-token" src={researchTokenUrl(me.color, token)} alt="" />
        <strong>{token === 'glass' ? 'Magnifying glass' : 'Notebook'}:</strong> {token === 'glass' ? row.glassText : row.bookText}. This high it is
        worth {plural(token === 'glass' ? row.glassPoints : row.bookPoints, 'point')}.
        {why && <small className="arnak-muted">The reward would give you nothing now. {why}</small>}
      </p>
    );
  };
  const waits = moves.length > 0 && !effect?.token && bookWaits(state, me, dest);
  const rescue = def.idol ? state.board.rescueStack ?? [] : [];
  return (
    <Sheet
      title={dest === 'temple' ? 'The Lost Temple' : `Research, row ${def.row}`}
      onClose={onClose}
      lock={lock}
      actions={moves.map(({ o, discount, cost }) => (
        <button
          key={`${o.token}-${discount}`}
          type="button"
          className="arnak-btn emerald"
          disabled={!effect?.free && !canPayResearch(me, { ...o, cost })}
          onClick={() => {
            onClose();
            onAct(
              effect
                ? { t: 'answer', value: { kind: 'research', token: o.token, dest: o.dest, discount } }
                : { t: 'research', token: o.token, dest: o.dest }
            );
          }}
        >
          <img src={researchTokenUrl(me.color, o.token)} alt="" width={24} height={24} />
          Move the {o.token === 'glass' ? 'magnifying glass' : 'notebook'} <Cost bag={cost} idol={def.idol && !effect?.free} />
        </button>
      ))}
    >
      <p>
        This step costs <Cost bag={def.cost} idol={def.idol} />
      </p>
      {dest === 'temple' ? (
        <p>
          Only the magnifying glass goes here. For the next one to arrive it is worth {TEMPLE_POINTS[Math.min(state.board.templeArrivals, 3)]} points
          {state.board.lostTempleBonus.length > 0 && ', and a bonus tile'}. After that you can buy temple tiles.
        </p>
      ) : (
        <>
          {gives('glass')}
          {gives('book')}
          {waits && <p className="arnak-muted">{waits}</p>}
          {bonus && (
            <p className="arnak-inline">
              <img src={bonusUrl(bonus)} alt="" width={30} height={30} /> The first one here also gets this tile: {BONUS_EFFECT[bonus].text.toLowerCase()}.
            </p>
          )}
          {def.bonusRow && (state.board.rowBonus ?? []).some(Boolean) && (
            <>
              <p>Whoever comes here also picks one of these tiles:</p>
              {(state.board.rowBonus ?? []).map(
                (b, i) =>
                  b && (
                    <p key={i} className="arnak-inline">
                      <img src={bonusUrl(b)} alt="" width={30} height={30} /> {BONUS_EFFECT[b].text}
                    </p>
                  )
              )}
            </>
          )}
          {rescue.length > 0 && (
            <div className="arnak-item">
              <img src={assistantUrl(rescue[0], false)} alt="" draggable={false} />
              <div>
                <strong>{plural(rescue.length, 'assistant')} waiting for help</strong>
                <p>Your magnifying glass rescues one of them, and you pick who.</p>
              </div>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
};

export const TempleSheet: React.FC<ActSheetProps & { stack: number }> = ({ state, seat, canAct, waiting, onAct, onClose, stack }) => {
  const me = state.players[seat];
  const { points } = TEMPLE_STACKS[stack];
  const pend = state.pending;
  const effect = pend?.type === 'research' ? pend : null;
  const lock = canAct ? whyNotTemple(state, stack) : waiting;
  const cost = templeTileCost(stack, state);
  return (
    <Sheet
      title={`Temple tile: ${points} points`}
      onClose={onClose}
      art={<img className="is-tile" src={templeTileUrl(points)} alt="" />}
      lock={lock}
      actions={
        !lock &&
        (effect?.discounts.length ? effect.discounts : [{}]).map((d, discount) => (
          <button
            key={discount}
            type="button"
            className="arnak-btn emerald"
            disabled={!canAfford(me, discountBag(cost, d))}
            onClick={() => {
              onClose();
              onAct(effect ? { t: 'answer', value: { kind: 'temple', stack, discount } } : { t: 'templeTile', stack });
            }}
          >
            Take the tile <Cost bag={discountBag(cost, d)} />
          </button>
        ))
      }
    >
      <p>
        It costs <Cost bag={cost} />
      </p>
      <p className="arnak-muted">{plural(state.board.templeStacks[stack], 'tile')} left in this stack. Only for whoever has reached the Lost Temple.</p>
    </Sheet>
  );
};
