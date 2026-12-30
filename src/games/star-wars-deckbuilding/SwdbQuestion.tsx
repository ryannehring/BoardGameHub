import React, { useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { ActionButton, damageTokenFor, DeckCardView, resourceTokenFor, type CardAction } from './Cards';
import { baseImageUrl, getBaseDef, getCardDef } from './data';
import {
  cardsWord, chooseNextBase, getEffectivePurchaseCost, getOpponent, getPlayer, getRecoverCandidates, getShipHp, resolveChoiceResOrRepair, resolveChooseDamageTarget,
  resolveCoruscantScry, resolveDestroyCapitalShip, resolveDiscardFromHand, resolveExileCards, resolveExileGalaxyRow, resolveFreeAcquire,
  resolveInquisitorChoice, resolveJawaBuyDiscard, resolveJerjerrodScry, resolveOpponentChoice, resolvePeekOpponentHand, resolveRecoverDiscard,
  resolveRevealGalaxyTop, resolveTatooineSwap, resourcesWord,
} from './engine';
import { resolvePick } from './expansionEngine';
import { canSeatBuyAffiliation, enemyFaction } from './factions';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import { askedBy, questionFor } from './tell';
import type { BaseDef, CardDef, CardInstance, PendingPrompt, StarWarsDeckState } from './types';
import type { Act, Readable } from './usePlay';

/** Something to choose, with a button of its own. A tap on the picture only shows it. */
interface Option extends Omit<CardAction, 'id' | 'tone'> {
  id: string;
  tone?: CardAction['tone'];
  def?: CardDef;
  base?: BaseDef;
  instance?: CardInstance;
  cost?: number;
  hp?: number;
  /** For a base in play: what is left of it, instead of what it does. */
  left?: number;
}

interface Answer { label: string; image?: string; go?: boolean; off?: string | null; run: () => void }

interface Question {
  /** Only to look at. */
  shown?: readonly CardDef[];
  /** One of these. */
  groups?: readonly { heading?: string; options: readonly Option[] }[];
  /** Some of these: tap the pictures, then the button. */
  several?: { groups: readonly { heading?: string; cards: readonly CardInstance[] }[]; min: number; max: number; label: (n: number) => string; run: (uids: string[]) => void };
  /** Said when there is nothing to choose from. */
  nothing?: string;
  answers?: readonly Answer[];
}

const TOKENS = SWDB_CUTOUT_ASSETS.tokens;

/** What can be answered. `first` is the first half of a swap. */
function questionOf(state: StarWarsDeckState, prompt: PendingPrompt, act: Act, first: string | null, setFirst: (uid: string | null) => void): Question {
  const me = getPlayer(state, prompt.faction);
  const them = getOpponent(state, prompt.faction);
  const card = (instance: CardInstance, label: string, run: () => void, more: Partial<Option> = {}): Option => ({ id: instance.uid, instance, def: getCardDef(instance.defId), label, run, ...more });
  const later = (on: boolean | undefined, run: () => void): Answer[] => (on ? [{ label: 'Later this turn', run }] : []);
  const none = (left: number, run: () => void): Answer => ({ label: left === 0 ? 'Go on' : 'No, thanks', go: left === 0, run });

  switch (prompt.type) {
    case 'pick': {
      const send = (id: string) => () => act((now) => resolvePick(now, [id]), false);
      const cards = prompt.options.filter((o) => o.defId);
      const free = prompt.options.some((o) => !o.disabled);
      return {
        shown: prompt.shownDefIds?.map(getCardDef),
        groups: cards.length > 0 ? [{ options: cards.map((o) => { const def = getCardDef(o.defId!); return { id: o.id, def, label: o.label === def.name ? 'Choose' : o.label, off: o.disabled, run: send(o.id) }; }) }] : undefined,
        answers: [
          ...prompt.options.filter((o) => !o.defId).map((o) => ({ label: o.label, off: o.disabled, go: true, run: send(o.id) })),
          ...(prompt.min === 0 || !free ? [{ label: free ? prompt.skipLabel ?? 'No, thanks' : 'Go on', go: !free, run: () => act((now) => resolvePick(now, []), false) }] : []),
        ],
      };
    }
    case 'choose-base':
      return { groups: [{ options: me.availableBaseIds.map((id) => ({ id, base: getBaseDef(id), label: `Take ${getBaseDef(id).name}`, run: () => act((now) => chooseNextBase(now, id), false) })) }] };
    case 'choice-inquisitor':
      return {
        answers: [
          { label: `${prompt.amount} attack`, image: damageTokenFor(prompt.amount), run: () => act((now) => resolveInquisitorChoice(now, 'attack')) },
          { label: resourcesWord(prompt.amount), image: resourceTokenFor(prompt.amount), run: () => act((now) => resolveInquisitorChoice(now, 'resource')) },
          { label: `${prompt.amount} Force`, image: TOKENS.forceMarker, run: () => act((now) => resolveInquisitorChoice(now, 'force')) },
        ],
      };
    case 'choice-res-or-repair': {
      const damage = me.activeBase?.damage ?? 0;
      return {
        answers: [
          { label: resourcesWord(prompt.resourcesAmount), image: resourceTokenFor(prompt.resourcesAmount), run: () => act((now) => resolveChoiceResOrRepair(now, 'resources')) },
          { label: `Repair ${Math.min(prompt.repairAmount, damage) || prompt.repairAmount} damage`, image: damageTokenFor(prompt.repairAmount), off: damage > 0 ? null : 'Your base has no damage', run: () => act((now) => resolveChoiceResOrRepair(now, 'repair')) },
        ],
      };
    }
    case 'opponent-choice':
      return {
        answers: [
          { label: 'Discard a card', off: me.hand.length > 0 ? null : 'Your hand is empty', run: () => act((now) => resolveOpponentChoice(now, 'discard'), false) },
          { label: prompt.kind === 'b-wing' ? 'It gets 2 more attack' : `${them.name} gets 1 Force`, run: () => act((now) => resolveOpponentChoice(now, 'bonus'), false) },
        ],
      };
    case 'discard-from-hand':
      return {
        several: { groups: [{ cards: me.hand }], min: prompt.count, max: prompt.count, label: () => `Discard ${cardsWord(prompt.count)}`, run: (uids) => act((now) => resolveDiscardFromHand(now, uids), false) },
        answers: prompt.canCancel ? [none(1, () => act((now) => resolveDiscardFromHand(now, []), false))] : [],
      };
    case 'exile-cards': {
      const groups = [
        ...(prompt.fromHand && me.hand.length > 0 ? [{ heading: 'Your hand', cards: me.hand }] : []),
        ...(prompt.fromDiscard && me.discard.length > 0 ? [{ heading: 'Your discard pile', cards: me.discard }] : []),
      ];
      return {
        several: { groups, min: prompt.exactCount ?? 1, max: prompt.maxCount, label: (n) => `Exile ${n > 0 ? cardsWord(n) : 'it'}${prompt.drawOnExile ? ` and draw ${prompt.drawOnExile}` : ''}`, run: (uids) => act((now) => resolveExileCards(now, uids), false) },
        nothing: groups.length === 0 ? 'You have no cards there now.' : undefined,
        answers: [none(groups.length, () => act((now) => resolveExileCards(now, []), false))],
      };
    }
    case 'free-acquire': {
      const cards = state.galaxyRow.filter(({ defId }) => {
        const def = getCardDef(defId);
        return prompt.allowedAffiliations.includes(def.affiliation) && (prompt.maxCost === null || def.cost <= prompt.maxCost);
      });
      return {
        groups: [{ options: cards.map((c) => card(c, 'Take it', () => act((now) => resolveFreeAcquire(now, c.uid, false), false), { tone: 'buy' })) }],
        nothing: cards.length === 0 ? 'There is no such card in the galaxy row now.' : undefined,
        answers: [...later(prompt.canDefer, () => act((now) => resolveFreeAcquire(now, null, true), false)), none(cards.length, () => act((now) => resolveFreeAcquire(now, null, false), false))],
      };
    }
    case 'coruscant-scry':
      return { groups: [{ options: prompt.cards.map((c) => card(c, 'This one stays', () => act((now) => resolveCoruscantScry(now, c.uid), false))) }] };
    case 'reveal-galaxy-top': {
      const { affiliation } = getCardDef(prompt.card.defId);
      return {
        shown: [getCardDef(prompt.card.defId)],
        nothing: affiliation === 'empire' ? `An Empire card: ${prompt.kind === 'scout-trooper' ? 'you get 1 Force' : 'you draw 1 card'}.` : affiliation === enemyFaction(state, prompt.faction) ? 'An enemy card: it is discarded.' : 'A gray card: it stays there, and nothing happens.',
        answers: [{ label: 'Go on', go: true, run: () => act(resolveRevealGalaxyTop, false) }],
      };
    }
    case 'jerjerrod-scry':
      return {
        shown: [getCardDef(prompt.card.defId)],
        groups: prompt.canSwap ? [{ heading: 'The galaxy row', options: state.galaxyRow.map((c) => card(c, 'Swap it', () => act((now) => resolveJerjerrodScry(now, c.uid), false))) }] : undefined,
        answers: [{ label: prompt.canSwap ? 'Swap nothing' : 'Go on', go: !prompt.canSwap, run: () => act((now) => resolveJerjerrodScry(now, null), false) }],
      };
    case 'peek-opponent-hand':
      return {
        shown: prompt.canPlaceOnTop ? undefined : them.hand.map((c) => getCardDef(c.defId)),
        groups: prompt.canPlaceOnTop ? [{ options: them.hand.map((c) => card(c, 'Onto the deck', () => act((now) => resolvePeekOpponentHand(now, c.uid), false))) }] : undefined,
        nothing: them.hand.length === 0 ? `${them.name} has no cards in hand.` : undefined,
        answers: [none(prompt.canPlaceOnTop ? them.hand.length : 0, () => act((now) => resolvePeekOpponentHand(now, null), false))],
      };
    case 'recover-discard': {
      const cards = getRecoverCandidates(me, prompt.filter);
      return {
        groups: [{ options: cards.map((c) => card(c, 'Take it', () => act((now) => resolveRecoverDiscard(now, c.uid, false), false))) }],
        nothing: cards.length === 0 ? 'There is no such card in your discard pile now.' : undefined,
        answers: [...later(prompt.canDefer, () => act((now) => resolveRecoverDiscard(now, null, true), false)), none(cards.length, () => act((now) => resolveRecoverDiscard(now, null, false), false))],
      };
    }
    case 'destroy-capital-ship': {
      const enemy = enemyFaction(state, prompt.faction);
      const inRow = state.galaxyRow.filter(({ defId }) => {
        const def = getCardDef(defId);
        return def.type === 'capital-ship' && (prompt.allowAnyGalaxyShips || (prompt.allowEnemyGalaxyShips && def.affiliation === enemy));
      });
      const destroy = (c: CardInstance, zone: 'opp-play' | 'galaxy-row') => card(c, 'Destroy it', () => act((now) => resolveDestroyCapitalShip(now, { zone, uid: c.uid }), false), { tone: 'attack' });
      const ships = prompt.allowOppShips ? them.capitalShips : [];
      return {
        groups: [
          ...(ships.length > 0 ? [{ heading: `${them.name}’s ships`, options: ships.map((c) => destroy(c, 'opp-play')) }] : []),
          ...(inRow.length > 0 ? [{ heading: 'Ships in the galaxy row', options: inRow.map((c) => destroy(c, 'galaxy-row')) }] : []),
        ],
        answers: [{ label: 'Not now', run: () => act((now) => resolveDestroyCapitalShip(now, null), false) }],
      };
    }
    case 'choose-damage-target': {
      const base = them.activeBase && getBaseDef(them.activeBase.defId);
      return {
        groups: [{
          options: [
            ...(base ? [{ id: base.id, base, left: base.hp - them.activeBase!.damage, label: `Hit ${base.name}`, tone: 'attack' as const, run: () => act((now) => resolveChooseDamageTarget(now, { kind: 'base' }), false) }] : []),
            ...them.capitalShips.map((c) => card(c, 'Hit it', () => act((now) => resolveChooseDamageTarget(now, { kind: 'ship', uid: c.uid }), false), { tone: 'attack', hp: getShipHp(state, them.faction, c) })),
          ],
        }],
        answers: [{ label: 'Not now', run: () => act((now) => resolveChooseDamageTarget(now, null), false) }],
      };
    }
    case 'jawa-buy-discard': {
      const cards = state.galaxyDiscard.filter((c) => canSeatBuyAffiliation(state, prompt.faction, getCardDef(c.defId).affiliation));
      const { resources } = state.turnPool;
      return {
        groups: [{
          options: cards.map((c) => {
            const cost = getEffectivePurchaseCost(state, c.defId);
            return card(c, `Buy for ${cost}`, () => act((now) => resolveJawaBuyDiscard(now, c.uid), false), { tone: 'buy', cost, off: resources >= cost ? null : `It costs ${cost}, you have ${resources}` });
          }),
        }],
        nothing: cards.length === 0 ? 'There is no card for you in the galaxy discard pile now.' : undefined,
        answers: [{ label: 'Not now', run: () => act((now) => resolveJawaBuyDiscard(now, null), false) }],
      };
    }
    case 'exile-galaxy-row':
      return {
        groups: [{ options: state.galaxyRow.map((c) => card(c, 'Discard it', () => act((now) => resolveExileGalaxyRow(now, c.uid, false), false))) }],
        answers: [...later(prompt.canDefer, () => act((now) => resolveExileGalaxyRow(now, null, true), false)), none(1, () => act((now) => resolveExileGalaxyRow(now, null, false), false))],
      };
    case 'tatooine-swap': {
      const back = state.galaxyDiscard.filter((c) => getCardDef(c.defId).affiliation === 'rebel');
      return {
        groups: back.length === 0 ? [] : [
          first
            ? { heading: '2. Which Rebel card comes into the row for it?', options: back.map((c) => card(c, 'This one', () => act((now) => resolveTatooineSwap(now, { rowCardUid: first, discardCardUid: c.uid }), false))) }
            : { heading: '1. Which card leaves the galaxy row?', options: state.galaxyRow.map((c) => card(c, 'This one', () => setFirst(c.uid))) },
        ],
        nothing: back.length === 0 ? 'There is no Rebel card in the galaxy discard pile now.' : undefined,
        answers: [...(first ? [{ label: 'Another card', run: () => setFirst(null) }] : []), none(back.length, () => act((now) => resolveTatooineSwap(now, null), false))],
      };
    }
  }
}

/** "Snowspeeder: choose a card" has the name of what asks as its title. */
function headOf(state: StarWarsDeckState, prompt: PendingPrompt): { title: string; text: string } {
  const full = questionFor(state, prompt);
  if (prompt.type === 'choose-base') return { title: 'Your next base', text: full };
  const [, card, rest] = /^([^:.]+): (.+)$/s.exec(full) ?? [];
  if (!card || !rest) return { title: askedBy(prompt) ?? 'Your choice', text: full };
  const theirs = prompt.type === 'discard-from-hand' && !prompt.canCancel && prompt.sourceName;
  return { title: theirs ? `${getOpponent(state, prompt.faction).name}’s ${card}` : card, text: rest.charAt(0).toUpperCase() + rest.slice(1) };
}

interface SwdbQuestionProps {
  state: StarWarsDeckState;
  prompt: PendingPrompt;
  act: Act;
  /** On a shared device: whose question it is. */
  asks: string | null;
  onRead: (what: Readable, actions?: readonly CardAction[]) => void;
}

/** A card, a base or a reward asks for a decision. The table can be looked at before the answer. */
export const SwdbQuestion: React.FC<SwdbQuestionProps> = ({ state, prompt, act, asks, onRead }) => {
  const [peeking, setPeeking] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  useEffect(() => {
    if (!peeking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if (e.key.toLowerCase() !== 'p' && e.key !== 'Escape') return;
      e.preventDefault();
      setPeeking(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [peeking]);

  const { title, text } = headOf(state, prompt);
  if (peeking) {
    return (
      <div className="sw-peek-banner" role="region" aria-label="The question waits">
        <span>Have a look at the table.</span>
        <button type="button" className="sw-big-btn is-go" onClick={() => setPeeking(false)}>Back to {title} <kbd className="sw-kbd">P</kbd></button>
      </div>
    );
  }

  const { shown, groups = [], several, nothing, answers = [] } = questionOf(state, prompt, act, first, setFirst);
  const toggle = (uid: string, max: number) =>
    setChosen(chosen.includes(uid) ? chosen.filter((c) => c !== uid) : max === 1 ? [uid] : chosen.length < max ? [...chosen, uid] : chosen);

  return (
    <TableDialog
      className="bgh-dialog-frame" maxWidth={900} label={title}
      onKeyDown={(e) => {
        if (e.key.toLowerCase() !== 'p' || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        setPeeking(true);
      }}
    >
      {/* The window gets the focus, so that no button looks like the answer. */}
      <div className="sw-sheet sw-question" tabIndex={-1} ref={(sheet) => sheet?.setAttribute('autofocus', '')}>
        <header>
          <h2>{asks && <small>{asks} decides</small>}{title}</h2>
          <button type="button" className="sw-peek-btn" onClick={() => setPeeking(true)}><Eye size={17} aria-hidden="true" /> Look at the table <kbd className="sw-kbd">P</kbd></button>
        </header>
        <div className="sw-sheet-body">
          <p className="sw-question-text">{text}</p>
          {shown && shown.length > 0 && (
            <div className="sw-options">{shown.map((def, i) => <DeckCardView key={i} def={def} variant="compact" onExpand={() => onRead({ kind: 'card', def })} />)}</div>
          )}
          {nothing && <p className="sw-question-nothing">{nothing}</p>}
          {groups.map((group, i) => (
            <section key={i}>
              {group.heading && <h3>{group.heading}</h3>}
              <div className="sw-options">
                {group.options.map(({ id, def, base, instance, cost, hp, left, tone = 'play', label, off, run }) => {
                  const action: CardAction = { id, tone, label, off, run };
                  return base ? (
                    <div key={id} className="sw-base-option">
                      <button type="button" onClick={() => onRead({ kind: 'base', def: base }, [action])} aria-label={`Read ${base.name}`}><img src={baseImageUrl(base.id)} alt="" /></button>
                      <h4>{base.name}<span>{left === undefined ? '' : `${left} of `}{base.hp} hit points</span></h4>
                      <p>{left === undefined && base.abilityText}</p>
                      <ActionButton action={action} className="sw-big-btn" />
                    </div>
                  ) : def && (
                    <DeckCardView
                      key={id} def={def} instance={instance} variant="compact" cost={cost} hp={hp} dimmed={Boolean(off)} actions={[action]} sayWhy
                      onExpand={() => onRead({ kind: 'card', def, instance }, [action])}
                    />
                  );
                })}
              </div>
            </section>
          ))}
          {several?.groups.map((group, i) => (
            <section key={i}>
              {group.heading && <h3>{group.heading}</h3>}
              <div className="sw-options">
                {group.cards.map((c) => (
                  <DeckCardView
                    key={c.uid} instance={c} variant="compact" selected={chosen.includes(c.uid)} onClick={() => toggle(c.uid, several.max)}
                    onExpand={(def) => onRead({ kind: 'card', def, instance: c }, [])}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        {(answers.length > 0 || several) && (
          <footer>
            {answers.map((a) => (
              <div key={a.label}>
                <button type="button" className={`sw-big-btn ${a.go ? 'is-go' : ''}`} disabled={Boolean(a.off)} onClick={a.run}>{a.image && <img src={a.image} alt="" />}{a.label}</button>
                {a.off && <p>{a.off}</p>}
              </div>
            ))}
            {several && several.groups.length > 0 && (
              <div><button type="button" className="sw-big-btn is-go" disabled={chosen.length < several.min} onClick={() => several.run([...chosen])}>{chosen.length < several.min ? `Tap ${several.max > several.min ? 'up to ' : ''}${cardsWord(several.max)}` : several.label(chosen.length)}</button></div>
            )}
          </footer>
        )}
      </div>
    </TableDialog>
  );
};
