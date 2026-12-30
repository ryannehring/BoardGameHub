import React, { useRef } from 'react';
import { Crosshair, Eye, Layers, Play as PlayIcon, Shield, Sparkles, Swords, X } from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import { useGlide } from '../../hub/useGlide';
import type { SetupChoreographyResult } from '../../hub/useSetupChoreography';
import { ActionButton, BaseCardView, damageTokenFor, DeckCardView, pileClass, resourceTokenFor } from './Cards';
import { cardImageUrl, getCardDef } from './data';
import {
  cardsWord, getEffectiveCardAttack, getEffectivePurchaseCost, getOpponent, getPlayer, getReadyUnitAttack, getShipHp, hasForce, isSimpleAutoPlayCard, playAllSimpleCards, playCard,
  resourcesWord, shieldLeft,
} from './engine';
import { seatFaction } from './factions';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import { ownerIn, type Reader } from './tell';
import type { CardInstance, Faction, PlayerState, StarWarsDeckState } from './types';
import type { Act, Play, Readable } from './usePlay';

const BACK = SWDB_CUTOUT_ASSETS.cardBacks.galaxy;

export type PileKind = 'my-deck' | 'my-discard' | 'their-discard' | 'galaxy-discard' | 'exiled';

export interface ZoneProps {
  state: StarWarsDeckState;
  /** The side that is drawn at the bottom. */
  near: Faction;
  /** Whose hand may be seen here. Null for whoever watches. */
  seat: Faction | null;
  reader: Reader;
  play: Play;
  act: Act;
  setup: SetupChoreographyResult;
  trail: Trail;
  /** The match and the side that is drawn at the bottom, for the pieces that travel. */
  board: string;
  /** Something covers the table: pieces travel later. */
  hold: boolean;
  onRead: (what: Readable) => void;
  onPile: (pile: PileKind) => void;
}

// ---------------------------------------------------------------- cards travel

type Trail = ReadonlyMap<string, string>;

/** Where every card is, by the names of the places on the table. */
function placesOf(state: StarWarsDeckState): Trail {
  const at = new Map<string, string>();
  const put = (cards: readonly CardInstance[], place: (i: number) => string) => cards.forEach((c, i) => at.set(c.uid, place(i)));
  put(state.galaxyRow, (i) => `row-${i}`);
  put(state.galaxyDeck, () => 'galaxy-deck');
  put(state.galaxyDiscard, () => 'galaxy-discard');
  put(state.outerRimPilots, () => 'pilots');
  for (const p of state.players) {
    put(p.hand, (i) => `hand-${p.faction}-${i}`);
    put(p.deck, () => `deck-${p.faction}`);
    put([...p.inPlay, ...p.capitalShips], () => `play-${p.faction}`);
    put(p.discard, () => `discard-${p.faction}`);
  }
  return at;
}

/** Where every card was before the last move. Empty in a match that has just come onto the table. */
export function useTrail(state: StarWarsDeckState): Trail {
  const last = useRef({ state, now: placesOf(state), before: new Map() as Trail });
  if (last.current.state !== state) last.current = { state, now: placesOf(state), before: last.current.state.seed === state.seed ? last.current.now : new Map() };
  return last.current.before;
}

/** Only the near hand has a place for every card, and the others have closed up since. */
function spotOf({ trail, near, state }: Pick<ZoneProps, 'trail' | 'near' | 'state'>, uid: string): string | undefined {
  const place = trail.get(uid);
  const [, hand, at] = /^hand-(\w+)-(\d+)$/.exec(place ?? '') ?? [];
  const last = getPlayer(state, near).hand.length - 1;
  return !hand ? place : hand === near && last >= 0 ? `hand-${near}-${Math.min(Number(at), last)}` : `hand-${hand}`;
}

/** What lies in here travels to its place. */
const Glider: React.FC<{ className: string; board: string; hold: boolean; spot?: string; children: React.ReactNode }> = ({ className, board, hold, spot, children }) => {
  const box = useRef<HTMLDivElement>(null);
  useGlide(box, board, { hold });
  return <div ref={box} className={className} data-glide-spot={spot}>{children}</div>;
};

/** The top of a discard pile. The card below stays in sight until the new one has landed on it. */
const PileTop: React.FC<{ view: ZoneProps; owner: PlayerState; className: string }> = ({ view, owner, className }) => (
  <Glider className={`sw-pile-spot ${className}`} board={view.board} hold={view.hold} spot={`discard-${owner.faction}`}>
    {owner.discard.length === 0
      ? <span className="sw-pile-empty-face"><Eye size={14} aria-hidden="true" /></span>
      : owner.discard.slice(-2).map((c) => (
        <span key={c.uid} className="sw-pile-face" data-glide={c.uid} data-glide-from={spotOf(view, c.uid)}><img src={cardImageUrl(c.defId)} alt="" draggable={false} /></span>
      ))}
  </Glider>
);

// ---------------------------------------------------------------- the other side

export const EnemyZone: React.FC<ZoneProps> = (view) => {
  const { state, near, reader, play, setup, trail, board, hold, onRead, onPile } = view;
  const them = getOpponent(state, near);
  const seat = them.faction;
  const whose = ownerIn(state, seat, reader);
  const cards = [...them.capitalShips, ...them.inPlay];
  const side = `sw-aff-${seatFaction(state, seat)}`;
  return (
    <section className="sw-zone sw-zone-opponent">
      <div className="sw-zone-row">
        <div className={setup.waveClass('bases', 'drop')} style={setup.itemStyle('bases', 0, 140)}>
          <BaseCardView
            base={them.activeBase} faction={seatFaction(state, seat)} owner={`${whose} base`} lost={them.destroyedBaseIds.length} basesToWin={state.settings.basesToWin}
            isOpponent shield={them.activeBase ? shieldLeft(state, them.activeBase.defId) : 0} action={play.mine ? play.forEnemyBase() : null} onExpand={(def) => onRead({ kind: 'base', def })}
          />
        </div>

        <div className="sw-ships-strip" data-glide-spot={`play-${seat}`}>
          <div className="sw-strip-header">
            <span><Shield size={12} aria-hidden="true" /> {whose} ships and cards</span>
            {state.activeFaction === seat && <span className="sw-strip-now">{resourcesWord(state.turnPool.resources)}, {getReadyUnitAttack(state, false)} attack</span>}
          </div>
          {cards.length === 0 ? (
            <div className="sw-empty-slot sw-empty-slot-compact">No ship guards this base.</div>
          ) : (
            <div className="sw-cards-row">
              <Glider className="sw-cards-line" board={board} hold={hold}>
                {cards.map((card) => {
                  const ship = them.capitalShips.includes(card);
                  return (
                    <div key={card.uid} data-glide={card.uid} data-glide-from={spotOf(view, card.uid)}>
                      <DeckCardView
                        instance={card} variant={ship ? 'enemy-ship' : 'play'} attack={getEffectiveCardAttack(state, card, false, seat)} hp={ship ? getShipHp(state, seat, card) : undefined}
                        fresh={trail.size > 0 && !trail.get(card.uid)?.startsWith('play')} actions={ship && play.mine ? play.forEnemyShip(card) : undefined}
                        onExpand={(def, instance) => onRead({ kind: 'card', def, instance })}
                      />
                    </div>
                  );
                })}
              </Glider>
            </div>
          )}
        </div>

        <div className="sw-opp-piles">
          <div className={`sw-opp-pile sw-opp-hand-pile ${side}`} data-glide-spot={`hand-${seat}`} role="img" aria-label={`${whose} hand, ${cardsWord(them.hand.length)}`}>
            <div className="sw-opp-hand-fan-mini">
              {them.hand.slice(0, 6).map((c, i, all) => {
                const off = i - (all.length - 1) / 2;
                return <span key={i} className={`sw-opp-mini-back ${side}`} style={{ transform: `translateX(${off * 8}px) rotate(${off * 6}deg)`, zIndex: i + 1 }}><img src={BACK} alt="" draggable={false} className="sw-card-back-img" /></span>;
              })}
            </div>
            <span className="sw-opp-pile-pill">Hand <strong>{them.hand.length}</strong></span>
          </div>
          <div className={`sw-opp-pile sw-opp-deck-pile ${side} ${pileClass(them.deck.length)}`} data-glide-spot={`deck-${seat}`}>
            <div className="sw-opp-card-frame sw-card-back">{them.deck.length > 0 && <img src={BACK} alt="" draggable={false} className="sw-card-back-img" />}</div>
            <span className="sw-opp-pile-pill">Deck <strong>{them.deck.length}</strong></span>
          </div>
          <button type="button" className={`sw-opp-pile sw-opp-discard-pile ${side} ${pileClass(them.discard.length)}`} onClick={() => onPile('their-discard')} aria-label={`${whose} discard pile, ${cardsWord(them.discard.length)}`}>
            <PileTop view={view} owner={them} className="sw-opp-card-frame" />
            <span className="sw-opp-pile-pill is-clickable">Discard <strong>{them.discard.length}</strong></span>
          </button>
        </div>
      </div>
    </section>
  );
};

// ---------------------------------------------------------------- the galaxy row

/** What waits for the next purchase of the player on turn. */
function waiting({ turnPool }: StarWarsDeckState): string[] {
  return [
    turnPool.nextBuyToHand && 'The next card you buy goes into your hand',
    turnPool.nextBuyToTop && 'The next card you buy goes on top of your deck',
    turnPool.nextDroidToTop && 'Your next Droid goes on top of your deck',
    turnPool.nextBhTrooperToHand && 'Your next Bounty Hunter or Trooper goes into your hand',
    turnPool.nextNeutralDiscount && `Your next gray card costs ${turnPool.nextNeutralDiscount} less`,
    turnPool.nuteReplace && 'You choose the next card that fills a gap here',
  ].filter((line): line is string => Boolean(line));
}

export const GalaxyZone: React.FC<ZoneProps> = (view) => {
  const { state, play, setup, trail, board, hold, onRead, onPile } = view;
  const exiled = state.exiled.length + state.players.reduce((sum, p) => sum + (p.exile?.length ?? 0), 0);
  const pilots = state.outerRimPilots.length;
  const read = (def: ReturnType<typeof getCardDef>, instance?: CardInstance) => onRead({ kind: 'card', def, instance });
  return (
    <section className="sw-zone sw-zone-galaxy">
      <div className="sw-strip-header">
        <span className="sw-galaxy-title">
          <Sparkles size={13} aria-hidden="true" /> Galaxy row
          <small className="sw-galaxy-meta">
            <span data-glide-spot="galaxy-deck">Deck {state.galaxyDeck.length}</span>
            <button type="button" className="sw-pile-link" onClick={() => onPile('galaxy-discard')}>Discarded {state.galaxyDiscard.length}</button>
            {exiled > 0 && <button type="button" className="sw-pile-link" onClick={() => onPile('exiled')}>Exiled {exiled}</button>}
          </small>
        </span>
        {play.mine && <div className="sw-galaxy-buffs">{waiting(state).map((line) => <span key={line} className="sw-buff-pill">{line}</span>)}</div>}
      </div>

      <div className="sw-galaxy-scroll">
        <Glider className="sw-galaxy-grid" board={board} hold={hold}>
          {state.galaxyRow.map((card, i) => {
            const more = play.alsoForRow(card);
            return (
              <div key={i} className={`sw-galaxy-slot ${setup.waveClass('galaxy', 'deal')}`} style={setup.itemStyle('galaxy', i, 75)} data-glide-spot={`row-${i}`}>
                <div key={card.uid} className="sw-row-card" data-glide={card.uid} data-glide-from={spotOf(view, card.uid)}>
                  <DeckCardView
                    instance={card} variant="galaxy" cost={play.mine ? getEffectivePurchaseCost(state, card.defId) : undefined} fresh={trail.size > 0 && !trail.get(card.uid)?.startsWith('row')}
                    actions={play.forRow(card)} onExpand={read}
                  />
                </div>
                {more.length > 0 && <div className="sw-row-extra-actions">{more.map((a) => <ActionButton key={a.id} action={a} className="btn-sm sw-row-extra-btn" />)}</div>}
              </div>
            );
          })}
          <div className={`sw-pilot-stack-wrap sw-galaxy-slot ${setup.waveClass('tracks', 'slide')}`} style={setup.itemStyle('tracks', 1, 90)} data-glide-spot="pilots">
            <DeckCardView
              def={getCardDef(state.outerRimPilots[pilots - 1]?.defId ?? (state.settings.edition === 'cw' ? 'cwn-outer-rim-pilot' : 'neu-outer-rim-pilot'))} instance={state.outerRimPilots[pilots - 1]}
              variant="galaxy" dimmed={pilots === 0} actions={play.forPilot()} onExpand={read}
            />
            <span className="sw-pilot-remaining-badge">{pilots === 0 ? 'None left' : `${pilots} left here`}</span>
          </div>
        </Glider>
      </div>
    </section>
  );
};

// ---------------------------------------------------------------- the near side

interface OwnZoneProps extends ZoneProps {
  tucked: boolean;
  onTuck: () => void;
  onEndTurn: () => void;
  /** Nothing is left to do, so the button stands out. */
  done: boolean;
  /** Fingers, not a mouse: a locked button says why right on the card. */
  isTouch: boolean;
}

export const OwnZone: React.FC<OwnZoneProps> = (view) => {
  const { state, near, seat, reader, play, act, setup, trail, board, hold, onRead, onPile, tucked, onTuck, onEndTurn, done, isTouch } = view;
  const me = getPlayer(state, near);
  const id = seatFaction(state, near);
  const whose = ownerIn(state, near, reader);
  const cards = [...me.capitalShips, ...me.inPlay];
  const ownTurn = state.activeFaction === near;
  const pool = ownTurn ? state.turnPool.resources : 0;
  const attack = play.mine ? play.attack : ownTurn ? getReadyUnitAttack(state, false) : 0;
  const force = hasForce(state, near);
  const { hand, deck, discard } = me;
  const isShip = (card: CardInstance) => getCardDef(card.defId).type === 'capital-ship';
  const ownBase = play.forOwnBase();
  return (
    <section className={`sw-zone sw-zone-self sw-unified-play-zone is-${id} ${tucked ? 'is-hand-tucked' : ''}`}>
      <div className="sw-dock-bar">
        <div className="sw-pool-meters">
          <div className="sw-meter sw-meter-res"><img src={resourceTokenFor(pool)} alt="" className="sw-token-sprite" /><span>Resources</span><strong>{pool}</strong></div>
          <div className="sw-meter sw-meter-atk"><img src={damageTokenFor(attack)} alt="" className="sw-token-sprite" /><span>Attack</span><strong>{attack}</strong></div>
          {play.rowAttack !== play.attack && <div className="sw-meter sw-meter-row"><Crosshair size={15} aria-hidden="true" /><span>In the row</span><strong>{play.rowAttack}</strong></div>}
          <div className={`sw-meter sw-meter-force ${force ? 'active' : ''}`}><img src={SWDB_CUTOUT_ASSETS.tokens.forceMarker} alt="" className="sw-token-sprite" /><span>{force ? 'Force: yes' : 'Force: no'}</span></div>
        </div>
        {seat !== null && (
          <div className="sw-dock-actions">
            <button type="button" className="btn btn-ghost btn-sm sw-hand-toggle-btn" disabled={hand.length === 0} onClick={onTuck}><Layers size={13} aria-hidden="true" /> {tucked ? 'Show hand' : 'Hide hand'}</button>
            <button type="button" className="btn btn-accent btn-sm sw-play-all" disabled={play.wait !== null || !hand.some((c) => isSimpleAutoPlayCard(getCardDef(c.defId)))} title={play.wait ?? undefined} onClick={() => act(playAllSimpleCards)}><PlayIcon size={13} aria-hidden="true" /> Play all</button>
            <button type="button" className={`btn btn-primary btn-sm sw-end-turn ${done ? 'is-ready-pulse' : ''}`} disabled={play.wait !== null} title={play.wait ?? undefined} onClick={onEndTurn}>End turn</button>
          </div>
        )}
      </div>

      <div className="sw-zone-row">
        <div className={setup.waveClass('bases', 'drop')} style={setup.itemStyle('bases', 1, 140)}>
          <BaseCardView
            base={me.activeBase} faction={id} owner={`${whose} base`} lost={me.destroyedBaseIds.length} basesToWin={state.settings.basesToWin}
            isOpponent={false} shield={me.activeBase ? shieldLeft(state, me.activeBase.defId) : 0} action={ownBase} sayWhy={isTouch} onExpand={(def) => onRead({ kind: 'base', def })}
          />
        </div>
        <div className="sw-play-area" data-glide-spot={`play-${near}`}>
          <div className="sw-strip-header">
            <span><Swords size={12} aria-hidden="true" /> {whose} ships and cards</span>
            {play.picked.length > 0
              ? <button type="button" className="btn btn-ghost btn-sm sw-clear-picked" onClick={play.clearPicked}><X size={13} aria-hidden="true" /> All cards attack again</button>
              : play.mine && cards.filter(play.canPick).length > 1 && <span className="sw-helper-hint">Tap cards to attack only with those.</span>}
          </div>
          {cards.length === 0 ? (
            <div className="sw-empty-slot">{ownTurn && seat !== null ? 'The cards you play lie here.' : 'No cards here now.'}</div>
          ) : (
            <div className="sw-cards-row">
              <Glider className="sw-cards-line" board={board} hold={hold}>
                {cards.map((card) => (
                  <div key={card.uid} data-glide={card.uid} data-glide-from={spotOf(view, card.uid)}>
                    <DeckCardView
                      instance={card} variant={isShip(card) ? 'ship' : 'play'} attack={getEffectiveCardAttack(state, card, false, near)} hp={isShip(card) ? getShipHp(state, near, card) : undefined}
                      selected={play.picked.includes(card.uid)} actions={play.forOwn(card)} sayWhy={isTouch}
                      onClick={play.canPick(card) ? () => play.pick(card.uid) : undefined} onExpand={(def, instance) => onRead({ kind: 'card', def, instance })}
                    />
                  </div>
                ))}
              </Glider>
            </div>
          )}
        </div>
      </div>

      <div className={`sw-hand-floating-overlay ${tucked ? 'is-tucked' : ''} ${hand.length === 0 ? 'is-empty-hand' : ''}`}>
        <div className="sw-hand-stage">
          <button
            type="button" className={`sw-pile-stack sw-pile-deck sw-aff-${id} ${setup.waveClass('tracks', 'slide')} ${pileClass(deck.length)}`} style={setup.itemStyle('tracks', 2, 80)}
            onClick={() => onPile('my-deck')} disabled={seat === null} aria-label={`${whose} deck, ${cardsWord(deck.length)}`}
          >
            <span className="sw-pile-card-frame sw-card-back" data-glide-spot={`deck-${near}`}>{deck.length > 0 ? <img src={BACK} alt="" draggable={false} className="sw-card-back-img" /> : <span className="sw-pile-empty-face"><Layers size={15} aria-hidden="true" /></span>}</span>
            <span className="sw-pile-label">Deck <strong>{deck.length}</strong></span>
          </button>

          <Glider className="sw-hand-spot" board={board} hold={hold} spot={`hand-${near}`}>
            <CardHandFan
              className="sw-hand-fan" mobileLayout="scroll" items={hand} getKey={(card) => card.uid} ariaLabel={seat === null ? `${whose} cards, face down` : 'Your hand'}
              maxStepDeg={0} maxHalfSpreadDeg={0} arcDepth={0} maxDropPx={0}
              isPlayable={() => seat !== null && play.wait === null}
              getSlotClassName={(card) => `sw-fan-slot ${seat !== null && isShip(card) ? 'is-ship' : 'is-unit'} ${setup.waveClass('hand', 'deal')}`}
              getSlotStyle={(_, i) => setup.itemStyle('hand', i, 70)}
              getCardClassName={(card) => `sw-fan-card ${seat === null ? 'is-back' : `sw-aff-${getCardDef(card.defId).affiliation} ${isShip(card) ? 'is-ship' : 'is-unit'} ${play.wait === null ? 'playable' : ''}`}`}
              renderItem={(card, i) => {
                const came = trail.get(card.uid);
                const isNew = came !== undefined && !came.startsWith(`hand-${near}`);
                return (
                  <div className="sw-hand-card" data-glide-spot={`hand-${near}-${i}`} data-glide={isNew ? card.uid : undefined} data-glide-from={isNew ? came : undefined}>
                    {seat === null
                      ? <img src={BACK} alt="" draggable={false} className="sw-hand-back" />
                      : <DeckCardView instance={card} variant="hand" onClick={play.wait === null ? () => act((now) => playCard(now, card.uid)) : undefined} onExpand={(def, instance) => onRead({ kind: 'card', def, instance })} />}
                  </div>
                );
              }}
              empty={<span className="sw-hand-empty-pill">{ownTurn && seat !== null ? 'Your hand is empty' : 'No cards in hand'}</span>}
            />
          </Glider>

          <button type="button" className={`sw-pile-stack sw-pile-discard ${pileClass(discard.length)}`} onClick={() => onPile('my-discard')} aria-label={`${whose} discard pile, ${cardsWord(discard.length)}`}>
            <PileTop view={view} owner={me} className="sw-pile-card-frame" />
            <span className="sw-pile-label">Discard <strong>{discard.length}</strong></span>
          </button>
        </div>
      </div>
    </section>
  );
};
