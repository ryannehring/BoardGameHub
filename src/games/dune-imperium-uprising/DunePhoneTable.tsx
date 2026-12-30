import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Info, Layers, Map as MapIcon, Minus, Plus, Scan, ScrollText, ShoppingBag, Sparkles, Swords, Trophy, User, X } from 'lucide-react';
import type { PanZoomHandle, PanZoomRect } from '../../hub/PanZoomStage';
import { useIsPhoneLandscape } from '../../hub/useViewport';
import { DIU_CARD_ASSETS, DIU_LEADER_ASSETS, DIU_TOKEN_ASSETS } from './assets';
import {
  BOARD_SPACES,
  BOARD_SPACE_ORDER,
  CARDS,
  CONFLICTS,
  CONTRACTS,
  FACTION_META,
  INTRIGUES,
  LEADERS,
  OBSERVATION_POSTS,
  SPACE_ICON_META,
} from './data';
import type { DuneInspectTarget } from './DuneHelpCard';
import {
  DunePhoneBoard,
  SpaceGlyphs,
  bestViewFor,
  postRect,
  spaceCost,
  spaceRect,
  spaceRewards,
} from './DunePhoneBoard';
import {
  canPlayIntrigue,
  getLegalCardsForSpace,
  getLegalSpacesForCard,
  getPlayerConflictStrength,
  getSpaceEligibility,
  previewRevealTotals,
} from './engine';
import type {
  BoardSpaceId,
  CardDef,
  DuneAction,
  DuneUprisingState,
  FactionId,
  ObservationPostId,
  PendingPrompt,
  PlayerState,
} from './types';

type Panel = 'map' | 'market' | 'intrigue' | 'house' | 'conflict';

const FACTIONS: FactionId[] = ['emperor', 'guild', 'bene-gesserit', 'fremen'];

interface DunePhoneTableProps {
  state: DuneUprisingState;
  me: PlayerState;
  isMyTurn: boolean;
  currentActor: PlayerState | null;
  activePrompt: PendingPrompt | null;
  directive: string;
  actionError: string | null;
  menu: React.ReactNode;
  onDispatch: (action: DuneAction) => void;
  onInspect: (target: DuneInspectTarget, note?: string) => void;
  onInspectPlayer: (playerId: string) => void;
  onOpenPile: (pile: 'deck' | 'playArea' | 'discard') => void;
  onOpenLog: () => void;
}

const IconDots: React.FC<{ def: CardDef }> = ({ def }) => (
  <span className="diu-ph-dots">
    {def.agentIcons.map((ic) => (
      <span
        key={ic}
        className="diu-icon-dot"
        style={{ background: SPACE_ICON_META[ic].color }}
        role="img"
        aria-label={SPACE_ICON_META[ic].label}
      >
        {SPACE_ICON_META[ic].symbol}
      </span>
    ))}
  </span>
);

const revealLine = (def: CardDef) =>
  def.revealText ?? `+${def.revealPersuasion} Persuasion, +${def.revealSwords} Swords`;

export const DunePhoneTable: React.FC<DunePhoneTableProps> = ({
  state,
  me,
  isMyTurn,
  currentActor,
  activePrompt,
  directive,
  actionError,
  menu,
  onDispatch,
  onInspect,
  onInspectPlayer,
  onOpenPile,
  onOpenLog,
}) => {
  const landscape = useIsPhoneLandscape();
  const mapRef = useRef<PanZoomHandle>(null);
  const mapAreaRef = useRef<HTMLDivElement>(null);

  const [panel, setPanel] = useState<Panel>('map');
  const [marketTab, setMarketTab] = useState<'cards' | 'contracts'>('cards');
  const [pickedCard, setPickedCard] = useState<string | null>(null);
  const [pickedSpace, setPickedSpace] = useState<BoardSpaceId | null>(null);
  const [pickedPost, setPickedPost] = useState<ObservationPostId | null>(null);
  const [pickedIntrigue, setPickedIntrigue] = useState<string | null>(null);
  const [asking, setAsking] = useState<'reveal' | 'end' | null>(null);

  // ── What the player can do right now ──
  const canSend = isMyTurn && !activePrompt && state.phase === 'agent-turns' && !me.hasRevealed;
  const canBuyNow = isMyTurn && !activePrompt && state.phase === 'agent-turns' && me.hasRevealed;
  const inCombat = isMyTurn && !activePrompt && state.phase === 'combat-intrigues';
  const spyPrompt = isMyTurn && activePrompt?.kind === 'place-spy' ? activePrompt : null;

  // Old picks simply stop counting once they are no longer valid.
  const card = canSend ? (me.hand.find((c) => c.uid === pickedCard) ?? null) : null;
  const legalForCard = card ? getLegalSpacesForCard(state, me.id, card.uid) : [];
  const cardsForSpace = canSend && pickedSpace ? getLegalCardsForSpace(state, me.id, pickedSpace) : [];
  const space =
    pickedSpace && (card ? legalForCard.includes(pickedSpace) : cardsForSpace.length > 0) ? pickedSpace : null;
  const post = spyPrompt && pickedPost && spyPrompt.eligiblePosts.includes(pickedPost) ? pickedPost : null;
  const intrigue = inCombat ? (me.intrigues.find((i) => i.uid === pickedIntrigue) ?? null) : null;

  const reachable = canSend
    ? BOARD_SPACE_ORDER.filter((id) => getLegalCardsForSpace(state, me.id, id).length > 0)
    : [];
  const litSpaces = card ? legalForCard : reachable;

  const clearPicks = useCallback(() => {
    setPickedCard(null);
    setPickedSpace(null);
    setPickedPost(null);
    setPickedIntrigue(null);
    setAsking(null);
  }, []);

  const act = (action: DuneAction) => {
    clearPicks();
    onDispatch(action);
  };

  // ── Map movement: only ever in answer to the player's own pick or a forced spy placement ──
  const glideTo = useCallback((rects: PanZoomRect[]) => {
    const box = mapAreaRef.current?.getBoundingClientRect();
    if (!box) return;
    const view = bestViewFor(rects, box.width, box.height);
    if (view) mapRef.current?.focus(view);
  }, []);

  useEffect(() => {
    const home = window.setTimeout(
      () => glideTo([spaceRect('high-council'), spaceRect('research-station'), spaceRect('spice-refinery')]),
      80
    );
    return () => window.clearTimeout(home);
  }, [glideTo, landscape]);

  const spyKey = spyPrompt ? `${spyPrompt.sourceLabel}|${spyPrompt.eligiblePosts.join()}` : '';
  useEffect(() => {
    if (!spyKey) return;
    setPanel('map');
    setPickedPost(null);
    glideTo((spyKey.split('|').pop() ?? '').split(',').map((id) => postRect(id as ObservationPostId)));
  }, [spyKey, glideTo]);

  const pickCard = (uid: string) => {
    setAsking(null);
    setPanel('map');
    // Space first, then card: one tap completes the pair.
    if (!card && space && cardsForSpace.some((c) => c.uid === uid)) {
      setPickedCard(uid);
      return;
    }
    setPickedSpace(null);
    if (pickedCard === uid) {
      setPickedCard(null);
      return;
    }
    setPickedCard(uid);
    glideTo(getLegalSpacesForCard(state, me.id, uid).map(spaceRect));
  };

  const pickSpace = (id: BoardSpaceId) => {
    setAsking(null);
    setPickedSpace(id);
    if (!card) {
      const matches = getLegalCardsForSpace(state, me.id, id);
      setPickedCard(matches.length === 1 ? matches[0]!.uid : null);
    }
    glideTo([spaceRect(id)]);
  };

  const lockReason = (id: BoardSpaceId): string | undefined => {
    if (!canSend) return undefined;
    if (card) return getSpaceEligibility(state, me.id, card.uid, id).reason;
    if (me.agentsAvailable <= 0) return 'No Agents left this round';
    const icon = BOARD_SPACES[id].icon;
    const holder = me.hand.find((c) => CARDS[c.defId]?.agentIcons.includes(icon));
    if (!holder) return `No card in hand has the ${SPACE_ICON_META[icon].label} icon`;
    return getSpaceEligibility(state, me.id, holder.uid, id).reason;
  };

  const tapSpace = (id: BoardSpaceId) => {
    if (spyPrompt) return;
    if (litSpaces.includes(id)) {
      pickSpace(id);
      return;
    }
    const why = lockReason(id);
    onInspect({ kind: 'space', spaceId: id }, why ? `You cannot go here now: ${why}` : undefined);
  };

  const contractAt = (id: BoardSpaceId) =>
    me.contracts
      .map((cId) => CONTRACTS[cId])
      .find(
        (c) =>
          c?.triggerKind === 'visit-space' &&
          (c.triggerSpaceId === id ||
            (c.id === 'con-espionage' && (id === 'espionage' || id === 'secrets')) ||
            (c.id === 'con-sardaukar-1' && (id === 'sardaukar' || id === 'gather-support')))
      );

  const reveal = previewRevealTotals(state, me.id);
  const conflict = state.activeConflictId ? CONFLICTS[state.activeConflictId] : null;
  const myStrength = getPlayerConflictStrength(me);
  const lastLog = state.log[0];
  const prices = [
    ...state.imperiumRow.map((c) => CARDS[c.defId]!.cost),
    ...(state.prepareTheWayStock > 0 ? [2] : []),
    ...(state.spiceMustFlowStock > 0 ? [9] : []),
  ];
  const couldStillBuy = canBuyNow && Math.min(...prices) <= me.revealPersuasion;

  // ── Dock: prompt, choices and confirmations ──
  let confirm: React.ReactNode = null;
  let strip: React.ReactNode;

  const backButton = (label: string, onClick: () => void) => (
    <button type="button" className="diu-btn diu-ph-back" onClick={onClick}>
      {label}
    </button>
  );
  const cancelPip = (onClick: () => void) => (
    <button type="button" className="diu-ph-x" aria-label="Cancel" onClick={onClick}>
      <X size={18} />
    </button>
  );
  const message = (title: string, sub?: string) => (
    <div className="diu-ph-message">
      <div className="diu-ph-message-text" role="status" aria-live="polite">
        <strong>{title}</strong>
        {actionError ? <span className="is-error">{actionError}</span> : sub ? <span>{sub}</span> : null}
      </div>
      <button type="button" className="diu-ph-log" onClick={onOpenLog} aria-label="Open action log">
        <ScrollText size={18} />
        <span>Log</span>
      </button>
    </div>
  );

  if (asking === 'reveal' && canSend) {
    confirm = (
      <>
        <div className="diu-ph-confirm-body">
          <h4>Reveal your hand?</h4>
          <p>
            You get <b>{reveal.persuasion} Persuasion</b> to buy cards
            {reveal.swords > 0 && (
              <>
                {' '}and <b>+{reveal.swords} {reveal.swords === 1 ? 'Sword' : 'Swords'}</b> in the Conflict (strength {reveal.projectedStrength})
              </>
            )}
            .{reveal.fremenBondActive ? ' Fremen Bond is active.' : ''}
          </p>
          <p className={me.agentsAvailable > 0 ? 'is-warn' : undefined}>
            {me.agentsAvailable > 0
              ? `You still have ${me.agentsAvailable} unsent ${me.agentsAvailable === 1 ? 'Agent' : 'Agents'}. Revealing ends your Agent turns this round.`
              : 'This ends your Agent turns this round.'}
          </p>
        </div>
        <div className="diu-ph-confirm-foot">
          {backButton('Not yet', () => setAsking(null))}
          <button
            type="button"
            className="diu-btn is-primary diu-ph-go"
            onClick={() => {
              act({ type: 'REVEAL_TURN', playerId: me.id });
              setMarketTab('cards');
              setPanel('market');
            }}
          >
            <Sparkles size={17} /> Reveal hand
          </button>
        </div>
      </>
    );
  } else if (asking === 'end' && canBuyNow) {
    confirm = (
      <>
        <div className="diu-ph-confirm-body">
          <h4>End your turn?</h4>
          <p className="is-warn">
            You can still afford a card with your {me.revealPersuasion} Persuasion. Unspent Persuasion is lost.
          </p>
        </div>
        <div className="diu-ph-confirm-foot">
          {backButton('Keep buying', () => {
            setAsking(null);
            setPanel('market');
          })}
          <button
            type="button"
            className="diu-btn is-primary diu-ph-go"
            onClick={() => act({ type: 'END_REVEAL', playerId: me.id })}
          >
            End turn
          </button>
        </div>
      </>
    );
  } else if (card && space) {
    const sp = BOARD_SPACES[space];
    const def = CARDS[card.defId]!;
    const elig = getSpaceEligibility(state, me.id, card.uid, space);
    const cost = spaceCost(state, space);
    const contract = contractAt(space);
    confirm = (
      <>
        <div className="diu-ph-confirm-body">
          <h4>
            {sp.name}
            {sp.isCombat && <span className="diu-ph-tag is-combat">Combat: deploy troops</span>}
          </h4>
          <div className="diu-ph-deal">
            <span>
              <i>Cost</i>
              {cost.length ? <SpaceGlyphs glyphs={cost} height={21} /> : <b>Free</b>}
            </span>
            <span>
              <i>Reward</i>
              <SpaceGlyphs glyphs={spaceRewards(space)} faction={sp.faction} height={21} />
            </span>
          </div>
          <p>{sp.detailText}</p>
          {elig.requiresInfiltrate && (
            <p className="is-warn">A rival Agent is here. You must recall your Spy to infiltrate.</p>
          )}
          {elig.gatherIntelPostId && <p>Your Spy watches this space: you may recall it to draw 1 card.</p>}
          {contract && <p className="is-good">Completes {contract.name}: {contract.rewardText}</p>}
          <p>
            <b>{def.name}</b>
            {def.agentText ? `: ${def.agentText}` : ' has no extra Agent effect.'}
          </p>
        </div>
        <div className="diu-ph-confirm-foot">
          {backButton('Back', () => setPickedSpace(null))}
          <button
            type="button"
            className="diu-btn is-primary diu-ph-go"
            onClick={() => act({ type: 'SEND_AGENT', playerId: me.id, cardUid: card.uid, spaceId: space })}
          >
            <img src={DIU_TOKEN_ASSETS.agent} alt="" /> Send Agent
          </button>
        </div>
      </>
    );
  } else if (post && spyPrompt) {
    const op = OBSERVATION_POSTS[post];
    confirm = (
      <>
        <div className="diu-ph-confirm-body">
          <h4>{op.label}</h4>
          <p>
            Your Spy will watch <b>{op.linkedSpaces.map((s) => BOARD_SPACES[s].name).join(', ')}</b>. Recall it
            later to enter one of them while it is occupied, or to draw a card when you go there.
          </p>
        </div>
        <div className="diu-ph-confirm-foot">
          {backButton('Back', () => setPickedPost(null))}
          <button
            type="button"
            className="diu-btn is-primary diu-ph-go"
            onClick={() => act({ type: 'RESOLVE_PROMPT', playerId: me.id, choiceId: post })}
          >
            <img src={DIU_TOKEN_ASSETS.spy} alt="" /> Place Spy
          </button>
        </div>
      </>
    );
  } else if (intrigue) {
    const def = INTRIGUES[intrigue.defId]!;
    const check = canPlayIntrigue(state, me.id, intrigue.uid);
    confirm = (
      <>
        <div className="diu-ph-confirm-body">
          <h4>{def.name}</h4>
          <p>{def.text}</p>
          {!check.legal && <p className="is-warn">{check.reason}</p>}
        </div>
        <div className="diu-ph-confirm-foot">
          {backButton('Back', () => setPickedIntrigue(null))}
          <button
            type="button"
            className="diu-btn is-combat diu-ph-go"
            disabled={!check.legal}
            onClick={() => act({ type: 'PLAY_INTRIGUE', playerId: me.id, intrigueUid: intrigue.uid })}
          >
            Play Intrigue
          </button>
        </div>
      </>
    );
  }

  if (spyPrompt) {
    strip = (
      <div className="diu-ph-picker">
        <div className="diu-ph-picker-head">
          <strong>Place a Spy: tap a glowing post</strong>
          {spyPrompt.optional && (
            <button
              type="button"
              className="diu-btn diu-ph-skip"
              onClick={() => act({ type: 'RESOLVE_PROMPT', playerId: me.id, choiceId: 'skip' })}
            >
              Skip
            </button>
          )}
        </div>
        <div className="diu-ph-chips">
          {spyPrompt.eligiblePosts.map((id) => (
            <button
              key={id}
              type="button"
              className="diu-ph-chip is-spy"
              onClick={() => {
                setPanel('map');
                setPickedPost(id);
                glideTo([postRect(id)]);
              }}
            >
              <strong>{OBSERVATION_POSTS[id].label.replace(/ Post$/, '')}</strong>
              <span>{OBSERVATION_POSTS[id].linkedSpaces.map((s) => BOARD_SPACES[s].name).join(', ')}</span>
            </button>
          ))}
        </div>
      </div>
    );
  } else if (card) {
    const def = CARDS[card.defId]!;
    const locked = BOARD_SPACE_ORDER.filter(
      (id) => def.agentIcons.includes(BOARD_SPACES[id].icon) && !legalForCard.includes(id)
    );
    strip = (
      <div className="diu-ph-picker">
        <div className="diu-ph-picker-head">
          <strong>
            {legalForCard.length > 0
              ? `${def.name}: ${legalForCard.length} ${legalForCard.length === 1 ? 'space' : 'spaces'} open`
              : def.agentIcons.length === 0
                ? `${def.name}: reveal only`
                : me.agentsAvailable <= 0
                  ? 'No Agents left. Reveal your hand.'
                  : `${def.name}: no space open`}
          </strong>
          {cancelPip(clearPicks)}
        </div>
        <div className="diu-ph-chips" key={card.uid}>
          {legalForCard.map((id) => {
            const cost = spaceCost(state, id);
            return (
              <button key={id} type="button" className="diu-ph-chip" data-chip={id} onClick={() => pickSpace(id)}>
                <strong>
                  {BOARD_SPACES[id].name}
                  {contractAt(id) ? ' 📜' : ''}
                </strong>
                <span>
                  {cost.length > 0 && (
                    <em>
                      <SpaceGlyphs glyphs={cost} height={16} />
                    </em>
                  )}
                  <SpaceGlyphs glyphs={spaceRewards(id)} faction={BOARD_SPACES[id].faction} height={16} />
                </span>
              </button>
            );
          })}
          {me.agentsAvailable > 0 &&
            locked.map((id) => (
              <button
                key={id}
                type="button"
                className="diu-ph-chip is-locked"
                onClick={() => tapSpace(id)}
              >
                <strong>{BOARD_SPACES[id].name}</strong>
                <span>{getSpaceEligibility(state, me.id, card.uid, id).reason?.replace('Occupied (need Spy to Infiltrate)', 'Occupied')}</span>
              </button>
            ))}
          {def.agentIcons.length === 0 && <span className="diu-ph-note">{revealLine(def)}. Pick another card to send an Agent.</span>}
        </div>
      </div>
    );
  } else if (space) {
    strip = (
      <div className="diu-ph-picker">
        <div className="diu-ph-picker-head">
          <strong>{BOARD_SPACES[space].name}: send which card?</strong>
          {cancelPip(clearPicks)}
        </div>
        <div className="diu-ph-chips">
          {cardsForSpace.map((c) => (
            <button key={c.uid} type="button" className="diu-ph-chip is-card" onClick={() => setPickedCard(c.uid)}>
              <strong>{CARDS[c.defId]!.name}</strong>
              <span>{CARDS[c.defId]!.agentText ?? 'No extra effect'}</span>
            </button>
          ))}
        </div>
      </div>
    );
  } else if (inCombat) {
    const combatCards = me.intrigues.filter((i) => INTRIGUES[i.defId]?.timing === 'combat');
    strip = (
      <div className="diu-ph-picker">
        <div className="diu-ph-picker-head">
          <strong>
            Combat! You {myStrength}
            {state.players
              .filter((p) => p.id !== me.id)
              .map((p) => `, ${p.name.split(' ')[0]} ${getPlayerConflictStrength(p)}`)
              .join('')}
          </strong>
        </div>
        <div className="diu-ph-chips">
          {combatCards.map((i) => (
            <button key={i.uid} type="button" className="diu-ph-chip is-combat" onClick={() => setPickedIntrigue(i.uid)}>
              <strong>{INTRIGUES[i.defId]!.name}</strong>
              <span>{INTRIGUES[i.defId]!.text}</span>
            </button>
          ))}
          {combatCards.length === 0 && <span className="diu-ph-note">No combat Intrigue to play. Pass to fight it out.</span>}
        </div>
      </div>
    );
  } else if (canBuyNow) {
    strip = message(`${me.revealPersuasion} Persuasion to spend`, 'Buy from the Market, then end your turn.');
  } else if (canSend) {
    strip =
      me.agentsAvailable > 0 && reachable.length > 0
        ? message(
            'Your turn: pick a card',
            `${me.agentsAvailable} ${me.agentsAvailable === 1 ? 'Agent' : 'Agents'} left to send. You can also tap a glowing space.`
          )
        : message('Your turn: reveal your hand', me.agentsAvailable > 0 ? 'No card can reach an open space.' : 'All your Agents are out.');
  } else if (isMyTurn && activePrompt) {
    strip = message('Make your choice', lastLog?.text);
  } else {
    strip = message(state.phase === 'game-over' ? directive : `Waiting for ${currentActor?.name ?? 'the next player'}…`, lastLog?.text);
  }

  const hand = (
    <div className="diu-ph-hand" aria-label="Your Hand of Cards">
      {me.hand.map((inst) => {
        const def = CARDS[inst.defId]!;
        const open = canSend ? getLegalSpacesForCard(state, me.id, inst.uid).length : 0;
        const isPicked = card?.uid === inst.uid;
        const matches = !card && space !== null && cardsForSpace.some((c) => c.uid === inst.uid);
        return (
          <div
            key={inst.uid}
            className={`diu-ph-card ${isPicked || matches ? 'is-picked' : ''} ${canSend && open === 0 ? 'is-idle' : ''}`}
          >
            <button
              type="button"
              className="diu-ph-card-main"
              aria-pressed={isPicked}
              onClick={() => (canSend ? pickCard(inst.uid) : onInspect({ kind: 'card', defId: def.id }))}
            >
              <span className="diu-ph-card-art">
                <img src={DIU_CARD_ASSETS[def.artKey]} alt="" draggable={false} />
                <IconDots def={def} />
              </span>
              <strong>{def.name}</strong>
              <span className="diu-ph-card-text">
                {def.agentText ?? (def.agentIcons.length === 0 ? 'Reveal only' : 'No extra effect')}
              </span>
              <span className="diu-ph-card-foot">
                {def.revealPersuasion > 0 && <span className="diu-pers-orb">✦{def.revealPersuasion}</span>}
                {def.revealSwords > 0 && <span className="diu-sword-orb">⚔{def.revealSwords}</span>}
                {open > 0 && <em>{open} open</em>}
              </span>
            </button>
            <button
              type="button"
              className="diu-ph-card-zoom"
              aria-label={`Enlarge ${def.name}`}
              onClick={() => onInspect({ kind: 'card', defId: def.id })}
            >
              <Info size={15} />
            </button>
          </div>
        );
      })}
      {me.hand.length === 0 && (
        <p className="diu-ph-note">
          {canBuyNow ? 'Hand revealed. Open the Market to buy.' : 'Your hand is empty until the next round.'}
        </p>
      )}
    </div>
  );

  // ── Panels ──
  const marketRow = (
    key: string,
    def: CardDef,
    buy: Extract<DuneAction, { type: 'ACQUIRE_CARD' }>,
    stock?: number
  ) => {
    const short = def.cost - me.revealPersuasion;
    const soldOut = stock !== undefined && stock <= 0;
    const canBuy = canBuyNow && short <= 0 && !soldOut;
    return (
      <div key={key} className={`diu-ph-buy-row ${canBuy ? 'is-affordable' : ''}`}>
        <button
          type="button"
          className="diu-ph-buy-info"
          aria-label={`Enlarge ${def.name}`}
          onClick={() => onInspect({ kind: 'card', defId: def.id })}
        >
          <span className="diu-ph-buy-art">
            <img src={DIU_CARD_ASSETS[def.artKey]} alt="" draggable={false} />
          </span>
          <span className="diu-ph-buy-text">
            <span className="diu-ph-buy-tags">
              <strong>{def.name}</strong>
              <IconDots def={def} />
              {def.factions.map((f) => (
                <b key={f} style={{ color: FACTION_META[f].color }}>{FACTION_META[f].short}</b>
              ))}
            </span>
            {def.agentText && <span><i>Agent</i> {def.agentText}</span>}
            <span><i className="is-reveal">Reveal</i> {revealLine(def)}</span>
          </span>
        </button>
        <button
          type="button"
          className="diu-btn is-primary diu-ph-buy-btn"
          disabled={!canBuy}
          onClick={() => onDispatch(buy)}
        >
          <b>✦{def.cost}</b>
          <span>{soldOut ? 'Sold out' : canBuyNow ? (short > 0 ? `${short} short` : 'Buy') : 'Cost'}</span>
        </button>
      </div>
    );
  };

  const contractRow = (cId: string, mine = false) => {
    const c = CONTRACTS[cId];
    if (!c) return null;
    return (
      <button
        key={cId}
        type="button"
        className={`diu-ph-line ${mine ? 'is-mine' : ''}`}
        onClick={() => onInspect({ kind: 'contract', contractId: cId })}
      >
        <strong>📜 {c.name}</strong>
        <span>{c.conditionText} → <b>{c.rewardText}</b></span>
      </button>
    );
  };

  const standings = state.players
    .map((p) => ({ p, str: getPlayerConflictStrength(p) }))
    .sort((a, b) => b.str - a.str);

  const panelHead = (title: string, extra?: React.ReactNode) => (
    <div className="diu-ph-panel-head">
      <h3>{title}</h3>
      {extra}
      <button type="button" className="diu-ph-x" aria-label={`Close ${title}`} onClick={() => setPanel('map')}>
        <X size={20} />
      </button>
    </div>
  );

  let panelBody: React.ReactNode = null;
  if (panel === 'market') {
    panelBody = (
      <>
        {panelHead(
          'Market',
          <div className="diu-ph-seg" role="tablist">
            <button type="button" role="tab" aria-selected={marketTab === 'cards'} onClick={() => setMarketTab('cards')}>
              Cards
            </button>
            <button type="button" role="tab" aria-selected={marketTab === 'contracts'} onClick={() => setMarketTab('contracts')}>
              Contracts {state.contractMarket.length}
            </button>
          </div>
        )}
        <div className="diu-ph-panel-scroll">
          {marketTab === 'cards' ? (
            <>
              <p className="diu-ph-lead">
                {canBuyNow ? (
                  <><b>✦ {me.revealPersuasion} Persuasion left.</b> {lastLog && lastLog.playerId === me.id && lastLog.text.includes('acquired') ? lastLog.text : 'Bought cards go to your discard pile.'}</>
                ) : (
                  `You buy after revealing your hand${canSend ? ` (✦ ${reveal.persuasion} now)` : ''}. Tap a card to enlarge it.`
                )}
              </p>
              {state.imperiumRow.map((inst) =>
                marketRow(inst.uid, CARDS[inst.defId]!, {
                  type: 'ACQUIRE_CARD',
                  playerId: me.id,
                  source: 'imperium-row',
                  cardUid: inst.uid,
                })
              )}
              {marketRow(
                'ptw',
                CARDS['prepare-the-way']!,
                { type: 'ACQUIRE_CARD', playerId: me.id, source: 'prepare-the-way' },
                state.prepareTheWayStock
              )}
              {marketRow(
                'smf',
                CARDS['spice-must-flow']!,
                { type: 'ACQUIRE_CARD', playerId: me.id, source: 'spice-must-flow' },
                state.spiceMustFlowStock
              )}
            </>
          ) : (
            <>
              <p className="diu-ph-lead">Claim one at Accept Contract or Dutiful Service. It pays as soon as you fulfil it.</p>
              {state.contractMarket.map((cId) => contractRow(cId))}
              {state.contractMarket.length === 0 && <p className="diu-ph-lead">Every public contract has been claimed.</p>}
              <h4>Yours</h4>
              {me.contracts.length > 0 ? me.contracts.map((cId) => contractRow(cId, true)) : <p className="diu-ph-lead">You hold no contract.</p>}
            </>
          )}
        </div>
      </>
    );
  } else if (panel === 'intrigue') {
    panelBody = (
      <>
        {panelHead(`Your Intrigue cards (${me.intrigues.length})`)}
        <div className="diu-ph-panel-scroll">
          {me.intrigues.length === 0 && (
            <p className="diu-ph-lead">You have none. Secrets, Assembly Hall and Sardaukar give Intrigue cards.</p>
          )}
          {me.intrigues.map((inst) => {
            const def = INTRIGUES[inst.defId]!;
            const check = canPlayIntrigue(state, me.id, inst.uid);
            const legal = isMyTurn && check.legal;
            return (
              <div key={inst.uid} className={`diu-ph-intrigue is-${def.timing}`}>
                <img src={DIU_CARD_ASSETS[def.artKey]} alt="" draggable={false} />
                <div>
                  <strong>{def.name}</strong>
                  <i>{def.timing}</i>
                  <p>{def.text}</p>
                  {legal ? (
                    <button
                      type="button"
                      className="diu-btn is-primary"
                      onClick={() => {
                        setPanel('map');
                        act({ type: 'PLAY_INTRIGUE', playerId: me.id, intrigueUid: inst.uid });
                      }}
                    >
                      Play {def.name}
                    </button>
                  ) : (
                    <span className="diu-lock-pill">
                      {def.timing === 'endgame'
                        ? 'Scores by itself at the end'
                        : def.timing === 'combat' && state.phase !== 'combat-intrigues'
                          ? 'Play it in the Combat step'
                          : (check.reason ?? 'Not now')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </>
    );
  } else if (panel === 'house') {
    const leader = LEADERS[me.leaderId];
    panelBody = (
      <>
        {panelHead('Your House')}
        <div className="diu-ph-panel-scroll">
          <button
            type="button"
            className="diu-ph-leader"
            onClick={() => onInspect({ kind: 'leader', leaderId: me.leaderId, playerId: me.id })}
          >
            <img src={DIU_LEADER_ASSETS[me.leaderId]} alt="" />
            <span>
              <strong>{leader.name}</strong>
              <span>{leader.passiveText}</span>
              <span><b>Signet Ring:</b> {leader.signetText}</span>
            </span>
          </button>
          <p className="diu-ph-lead">
            <b>{me.agentsAvailable} of {me.agentsTotal}</b> Agents left · <b>{me.spiesAvailable} of 3</b> Spies left ·{' '}
            <b>{me.garrison}</b> {me.garrison === 1 ? 'Troop' : 'Troops'} in garrison
            {me.hasHighCouncil ? ' · High Council seat (+2 ✦ per reveal)' : ''}
            {me.hasMakerHooks ? ' · Maker Hooks (can summon Sandworms)' : ''}
          </p>
          <div className="diu-ph-piles">
            <button type="button" className="diu-btn" onClick={() => onOpenPile('deck')}><Layers size={15} /> Deck {me.deck.length}</button>
            <button type="button" className="diu-btn" onClick={() => onOpenPile('playArea')}>In play {me.playArea.length}</button>
            <button type="button" className="diu-btn" onClick={() => onOpenPile('discard')}>Discard {me.discard.length}</button>
          </div>
          <h4>Influence</h4>
          <div className="diu-ph-influence" style={{ gridTemplateColumns: `minmax(0, 1.5fr) repeat(${state.players.length}, minmax(0, 1fr))` }}>
            <span />
            {state.players.map((p) => (
              <span key={p.id} className="is-name"><i style={{ background: p.color }} />{p.id === me.id ? 'You' : p.name.split(' ')[0]}</span>
            ))}
            {FACTIONS.map((f) => (
              <React.Fragment key={f}>
                <span style={{ color: FACTION_META[f].color }}>{FACTION_META[f].name}</span>
                {state.players.map((p) => (
                  <b key={p.id}>
                    {p.influence[f]}
                    {state.alliances[f] === p.id ? ' ♛' : ''}
                  </b>
                ))}
              </React.Fragment>
            ))}
          </div>
          <p className="diu-ph-lead">At 2: +1 point. At 4: the Alliance ♛ and +1 point, until a rival passes you.</p>
          <h4>Contracts</h4>
          {me.contracts.length > 0 ? me.contracts.map((cId) => contractRow(cId, true)) : <p className="diu-ph-lead">You hold no contract.</p>}
        </div>
      </>
    );
  } else if (panel === 'conflict' && conflict) {
    panelBody = (
      <>
        {panelHead('Conflict')}
        <div className="diu-ph-panel-scroll">
          <div className="diu-ph-conflict-card">
            <img src={DIU_CARD_ASSETS[conflict.artKey]} alt="" draggable={false} />
            <div>
              <strong>{conflict.name}</strong>
              <span><b>1st</b> {conflict.first.label}</span>
              <span><b>2nd</b> {conflict.second.label}</span>
              {state.players.length >= 3 && <span><b>3rd</b> {conflict.third.label}</span>}
            </div>
          </div>
          {standings.map(({ p, str }, i) => (
            <button key={p.id} type="button" className="diu-ph-standing" style={{ borderLeftColor: p.color }} onClick={() => onInspectPlayer(p.id)}>
              <b>{str > 0 ? standings.filter((s) => s.str > str).length + 1 : '–'}</b>
              <span>
                <strong>{p.name}{str > 0 && standings.some((s, j) => j !== i && s.str === str) ? ' (tied)' : ''}</strong>
                <span>
                  {p.conflictTroops} {p.conflictTroops === 1 ? 'troop' : 'troops'}
                  {p.conflictSandworms > 0
                    ? `, ${p.conflictSandworms} ${p.conflictSandworms === 1 ? 'sandworm' : 'sandworms'}`
                    : ''}
                  , {p.conflictSwords} {p.conflictSwords === 1 ? 'sword' : 'swords'} · {p.garrison} in garrison
                </span>
              </span>
              <b className="is-str">⚔ {str}</b>
            </button>
          ))}
          <p className="diu-ph-lead">
            Troops count 2, Sandworms 3, swords 1. Tied forces drop one reward. A Sandworm doubles your reward.{' '}
            {conflict.shieldWallProtected
              ? state.shieldWallIntact
                ? 'The Shield Wall keeps Sandworms out of this Conflict.'
                : 'The Shield Wall is breached, so Sandworms can join.'
              : 'The Shield Wall does not protect this Conflict.'}
          </p>
        </div>
      </>
    );
  }

  const tab = (id: Panel, label: string, icon: React.ReactNode, badge?: number) => (
    <button
      type="button"
      className={`diu-ph-tab ${panel === id ? 'is-active' : ''}`}
      aria-pressed={panel === id}
      onClick={() => setPanel((cur) => (cur === id ? 'map' : id))}
    >
      {icon}
      <span>{label}</span>
      {badge ? <b>{badge}</b> : null}
    </button>
  );

  // While a confirm panel is up its own button is the only primary action.
  let primary: React.ReactNode = <span className="diu-ph-primary is-empty">{isMyTurn ? '' : 'Not your turn'}</span>;
  if (!confirm) {
    if (canSend) {
      primary = (
        <button
          type="button"
          className={`diu-btn diu-ph-primary ${reachable.length === 0 ? 'is-primary' : ''}`}
          onClick={() => {
            clearPicks();
            setPanel('map');
            setAsking('reveal');
          }}
        >
          <strong>Reveal hand</strong>
          <span>✦ {reveal.persuasion}{reveal.swords > 0 ? ` · ⚔ +${reveal.swords}` : ''}</span>
        </button>
      );
    } else if (canBuyNow) {
      primary = (
        <button
          type="button"
          className="diu-btn is-primary diu-ph-primary"
          onClick={() => {
            setPanel('map');
            if (couldStillBuy) setAsking('end');
            else act({ type: 'END_REVEAL', playerId: me.id });
          }}
        >
          <strong>End turn</strong>
          <span>✦ {me.revealPersuasion} left</span>
        </button>
      );
    } else if (inCombat) {
      primary = (
        <button
          type="button"
          className="diu-btn is-combat diu-ph-primary"
          onClick={() => act({ type: 'PASS_COMBAT', playerId: me.id })}
        >
          <strong>Pass</strong>
          <span>Play no Intrigue</span>
        </button>
      );
    }
  }

  const resources: Array<[string, string, number]> = [
    ['Spice', DIU_TOKEN_ASSETS.spice, me.spice],
    ['Solari', DIU_TOKEN_ASSETS.solari, me.solari],
    ['Water', DIU_TOKEN_ASSETS.water, me.water],
    ['Garrison troops', DIU_TOKEN_ASSETS.troop, me.garrison],
    ['Spies', DIU_TOKEN_ASSETS.spy, me.spiesAvailable],
  ];

  return (
    <div className="diu-phone">
      <header className="diu-ph-bar">
        <span className="diu-ph-round">Round<b>{state.round}/{state.maxRounds}</b></span>
        <button type="button" className="diu-ph-res" onClick={() => setPanel('house')} aria-label="Your House and resources">
          <span><Trophy size={15} color="#fbbf24" /><b>{me.vp}</b></span>
          {resources.map(([label, src, n]) => (
            <span key={label}><img src={src} alt={label} /><b>{n}</b></span>
          ))}
          {me.hasMakerHooks && <span><img src={DIU_TOKEN_ASSETS.makerHooks} alt="Maker Hooks" /></span>}
        </button>
        {menu}
      </header>

      <section className={`diu-ph-players ${state.players.length > 3 ? 'is-four' : ''}`} aria-label="Houses">
        {state.players.map((p) => {
          const active = p.id === currentActor?.id && state.phase !== 'game-over';
          return (
            <button
              key={p.id}
              type="button"
              className={`diu-ph-player ${active ? 'is-active' : ''}`}
              style={{ borderBottomColor: p.color }}
              onClick={() => onInspectPlayer(p.id)}
              aria-label={`${p.name}: ${p.vp} victory points, strength ${getPlayerConflictStrength(p)}, ${p.garrison} in garrison, ${p.agentsAvailable} agents left, ${p.hand.length} cards in hand`}
            >
              <span className="diu-ph-player-top">
                <span>{p.id === me.id ? 'You' : p.name}</span>
                <b>{p.vp} points</b>
              </span>
              <span className="diu-ph-player-stats">
                <span><Swords size={12} color="#fca5a5" />{getPlayerConflictStrength(p)}</span>
                <span><i className="diu-ph-cube" />{p.garrison}</span>
                <span>
                  <svg className="diu-ph-pawn" viewBox="0 0 12 15" aria-hidden="true">
                    <path d="M6 0a3 3 0 0 1 1.6 5.6L10 12h1.5v3H.5v-3H2l2.4-6.4A3 3 0 0 1 6 0z" />
                  </svg>
                  {p.agentsAvailable}
                </span>
                <span><i className="diu-ph-cardback" />{p.hand.length}</span>
              </span>
            </button>
          );
        })}
      </section>

      <div className="diu-ph-map-area" ref={mapAreaRef}>
        <DunePhoneBoard
          state={state}
          mapRef={mapRef}
          humanActorId={canSend ? me.id : null}
          selectedCardUid={card?.uid ?? null}
          legalSpaces={litSpaces}
          selectedSpaceId={space}
          spyTargets={spyPrompt?.eligiblePosts ?? null}
          selectedPostId={post}
          onTapSpace={tapSpace}
          onTapPost={(id) => {
            setPickedPost(id);
            glideTo([postRect(id)]);
          }}
          onTapConflict={() => setPanel('conflict')}
          onTapTrack={() => setPanel('house')}
        />
        {conflict && (
          <button type="button" className="diu-ph-conflict-chip" onClick={() => setPanel('conflict')}>
            <Swords size={15} />
            <span>
              <strong>{conflict.name}</strong>
              <span>1st: {conflict.first.label}</span>
            </span>
          </button>
        )}
        <div className="diu-ph-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => mapRef.current?.zoomBy(1.35)}><Plus size={18} /></button>
          <button type="button" aria-label="Zoom out" onClick={() => mapRef.current?.zoomBy(1 / 1.35)}><Minus size={18} /></button>
          <button type="button" aria-label="Show the whole board" onClick={() => mapRef.current?.zoomBy(0.01)}><Scan size={18} /></button>
        </div>
      </div>

      <div className="diu-ph-dock">
        {confirm ? (
          <div className="diu-ph-confirm" role="group" aria-label="Confirm">{confirm}</div>
        ) : (
          <>
            <div className="diu-ph-strip">{strip}</div>
            {hand}
          </>
        )}
      </div>

      {panelBody && <section className="diu-ph-panel">{panelBody}</section>}

      <nav className="diu-ph-nav" aria-label="Table views">
        {tab('map', 'Map', <MapIcon size={18} />)}
        {tab('market', 'Market', <ShoppingBag size={18} />)}
        {tab('intrigue', 'Intrigue', <Sparkles size={18} />, me.intrigues.length)}
        {tab('house', 'House', <User size={18} />)}
        {primary}
      </nav>
    </div>
  );
};
