import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Eye, Layers, MessageSquareText, X } from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../../hub/PanZoomStage';
import {
  CARD_BACK_URL,
  FEAR_TILE_URL,
  IDOL_BACK_URL,
  PLAYER_COLOR_HEX,
  assistantUrl,
  bonusUrl,
  cardImageUrl,
  guardianUrl,
  idolUrl,
  researchTokenUrl,
  resourceUrl,
  rivalTileUrl,
  siteTileUrl,
  templeTileUrl,
} from '../assets';
import {
  BONUS_EFFECT,
  DISCOVER_COST,
  IDOL_REWARD,
  IDOL_SLOT_OPTIONS,
  IDOL_SLOT_POINTS,
  SITE_TILES,
  TEMPLE_POINTS,
  TEMPLE_STACKS,
  boardSide,
  researchSpace,
  rivalTile,
} from '../data/board';
import { cardDef } from '../data/cards';
import {
  availableArchaeologists,
  canAfford,
  canPayResearch,
  canPlayCard,
  cardPrice,
  describeBag,
  discountBag,
  freeSpaces,
  guardianDef,
  isDiscovered,
  pendingSummary,
  playerOnSite,
  researchOptions,
  researchRow,
  scorePlayer,
  scoreRival,
  siteName,
  templeTileCost,
} from '../engine/arnakEngine';
import { assistantDef, cardTravel } from '../engine/core';
import type {
  AnswerValue,
  ArnakAction,
  ArnakState,
  Pending,
  PlayerState,
  Res,
  ResBag,
  ResearchSpaceId,
  SiteState,
  TravelIcon,
} from '../types';
import {
  ArnakBoard,
  ArnakMarketRow,
  ArnakResearchTrack,
  Level0SiteArt,
  Meeple,
  type BoardHandlers,
  type BoardTargets,
} from './ArnakBoard';
import { TRAVEL_GLYPH, TravelChip } from './ArnakPieces';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const RES_ORDER: Res[] = ['coin', 'compass', 'tablet', 'arrowhead', 'jewel'];
const L0_REWARD = [
  'Gain 2 coins.',
  'Gain 2 compasses.',
  'Gain 2 tablets.',
  'Gain an arrowhead.',
  'Use up a card from your hand to gain a jewel.',
];
const glyphs = (icons: TravelIcon[]) => icons.map((i) => TRAVEL_GLYPH[i]).join('');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What digging at (or discovering) a site gives, in words. */
export function siteRewardText(site: SiteState): string {
  if (site.level === 0) return L0_REWARD[site.index];
  if (site.tile) return SITE_TILES.find((t) => t.id === site.tile)?.text ?? '';
  const idol = site.idols[0] ? `${IDOL_REWARD[site.idols[0]].text}. ` : '';
  return `${idol}Keep ${plural(site.idols.length, 'idol')} (3 VP each), reveal the site and take its reward. A guardian awakens.`;
}

const Cost: React.FC<{ bag: ResBag; idol?: boolean }> = ({ bag, idol }) => {
  const parts = RES_ORDER.filter((k) => (bag[k] ?? 0) > 0);
  if (!parts.length && !idol) return <span className="arnak-ph-cost">Free</span>;
  return (
    <span className="arnak-ph-cost">
      {idol && (
        <>
          1<img src={IDOL_BACK_URL} alt="idol from your supply crates" />
        </>
      )}
      {parts.map((k) => (
        <React.Fragment key={k}>
          {bag[k]}
          <img src={resourceUrl(k)} alt={k} />
        </React.Fragment>
      ))}
    </span>
  );
};

function missing(p: PlayerState, bag: ResBag): ResBag {
  return discountBag(bag, p.res);
}

// ---------------------------------------------------------------- Bottom sheet

export const PhoneSheet: React.FC<{
  title: string;
  kicker?: string;
  art?: React.ReactNode;
  /** Cards get a large picture above the text; everything else a thumbnail beside it. */
  card?: boolean;
  lock?: string | null;
  actions?: React.ReactNode;
  onClose?: () => void;
  children?: React.ReactNode;
}> = ({ title, kicker, art, card, lock, actions, onClose, children }) => (
  <div className="arnak-ph-backdrop" onClick={onClose}>
    <div
      className={`arnak-ph-sheet arnak-folio${card ? ' is-card' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="arnak-ph-sheet-head">
        <div>
          {kicker && <small>{kicker}</small>}
          <h3>{title}</h3>
        </div>
        {onClose && (
          <button type="button" className="arnak-ph-x" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={20} />
          </button>
        )}
      </div>
      <div className="arnak-ph-sheet-main">
        {art && <div className="arnak-ph-sheet-art">{art}</div>}
        <div className="arnak-ph-sheet-body">{children}</div>
      </div>
      {(lock || actions) && (
        <div className="arnak-ph-sheet-foot">
          {lock && <div className="arnak-ph-lock">{lock}</div>}
          {actions}
        </div>
      )}
    </div>
  </div>
);

// ---------------------------------------------------------------- Pending choices

type ModalPending = Exclude<
  Pending['type'],
  'arch' | 'freeDigL0' | 'overcome' | 'activate' | 'moveGuardian' | 'relocate' | 'buy' | 'research'
>;

const PENDING_TAB: Partial<Record<Pending['type'], PhoneTab>> = {
  arch: 'map',
  freeDigL0: 'map',
  overcome: 'map',
  activate: 'map',
  moveGuardian: 'map',
  relocate: 'map',
  buy: 'market',
  research: 'research',
};

/** Every choice that is not made on the board: tap to pick, read it, then confirm. */
export const PhonePendingSheet: React.FC<{
  state: ArnakState;
  player: PlayerState;
  onAnswer: (v: AnswerValue) => void;
  onPayTravel: (icons: TravelIcon[]) => void;
}> = ({ state, player, onAnswer, onPayTravel }) => {
  const [sel, setSel] = useState<string | number | null>(null);
  const [peek, setPeek] = useState(false);
  const pend = state.pending;
  if (!pend || PENDING_TAB[pend.type]) return null;
  const type = pend.type as ModalPending;

  if (peek) {
    return (
      <button type="button" className="arnak-btn emerald arnak-ph-peekbar" onClick={() => setPeek(false)}>
        Return to Choice
      </button>
    );
  }

  const answer = (v: AnswerValue) => {
    setSel(null);
    onAnswer(v);
  };
  const skip = (label = 'Skip') => (
    <button type="button" className="arnak-btn ghost" onClick={() => answer({ kind: 'skip' })}>
      {label}
    </button>
  );

  let title = 'Expedition Choice';
  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;

  if (pend.type === 'option') {
    title = pend.pick > 1 ? `Choose ${pend.pick}` : 'Choose One';
    body = (
      <div className="arnak-ph-options">
        {pend.options.map((o, i) => {
          const already = (pend.picked ?? []).includes(i);
          return (
            <button
              key={i}
              type="button"
              className="arnak-btn primary"
              disabled={o.disabled || already}
              onClick={() => answer({ kind: 'option', index: i })}
            >
              {already ? `✓ ${o.label}` : o.label}
            </button>
          );
        })}
      </div>
    );
    foot = pend.skippable ? skip() : null;
  } else if (pend.type === 'idolSlotEffect') {
    title = 'Idol Slot Effect';
    body = (
      <div className="arnak-ph-options">
        {IDOL_SLOT_OPTIONS.map((o, i) => (
          <button
            key={i}
            type="button"
            className="arnak-btn primary"
            onClick={() => answer({ kind: 'option', index: i })}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  } else if (pend.type === 'selectCard') {
    const verb = { exile: 'Exile', useUp: 'Use Up', keep: 'Keep', topReturn: 'Return' }[pend.purpose];
    title = { exile: 'Exile a Card', useUp: 'Use Up a Card', keep: 'Keep a Card', topReturn: 'Return a Card' }[
      pend.purpose
    ];
    const groups = [
      { label: 'Revealed cards', cards: pend.from.includes('drawn') ? pend.drawn ?? [] : [] },
      { label: 'Your hand', cards: pend.from.includes('hand') ? player.hand : [] },
      { label: 'Your play area', cards: pend.from.includes('play') ? player.play : [] },
    ].filter((g) => g.cards.length);
    const picked = groups.flatMap((g) => g.cards).find((c) => c.uid === sel);
    const def = picked && cardDef(picked.id);
    body = (
      <>
        {groups.map((g) => (
          <div key={g.label}>
            <div className="arnak-field-label">{g.label}</div>
            <div className="arnak-ph-pick">
              {g.cards.map((c) => (
                <button
                  key={c.uid}
                  type="button"
                  className={`arnak-ph-pickcard${sel === c.uid ? ' on' : ''}`}
                  aria-pressed={sel === c.uid}
                  aria-label={cardDef(c.id).name}
                  onClick={() => setSel(c.uid)}
                >
                  <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </>
    );
    foot = (
      <>
        <div className="arnak-ph-picked">
          {def ? (
            <>
              <strong>{def.name}</strong> ({def.points} VP). {def.kind === 'fear' ? 'No effect.' : def.text}
            </>
          ) : (
            'Tap a card to read it.'
          )}
        </div>
        <button
          type="button"
          className="arnak-btn emerald"
          disabled={!picked}
          onClick={() => picked && answer({ kind: 'card', uid: picked.uid })}
        >
          {def ? `${verb} ${def.name}` : `${verb} a card`}
        </button>
        {pend.allowFearTile && player.fearTiles > 0 && (
          <button type="button" className="arnak-btn teal" onClick={() => answer({ kind: 'fearTile' })}>
            <img src={FEAR_TILE_URL} alt="" width={18} height={18} /> Exile Fear Tile (+2 VP)
          </button>
        )}
        {pend.optional && skip(pend.purpose === 'topReturn' ? 'Return None' : 'Skip')}
      </>
    );
  } else if (pend.type === 'lostTempleBonus') {
    title = 'Lost Temple Bonus';
    body = (
      <div className="arnak-ph-options">
        {state.board.lostTempleBonus.map((b, i) => (
          <button
            key={i}
            type="button"
            className="arnak-btn primary"
            onClick={() => answer({ kind: 'bonus', index: i })}
          >
            <img src={bonusUrl(b)} alt="" width={34} height={34} /> {BONUS_EFFECT[b].text}
          </button>
        ))}
      </div>
    );
  } else if (pend.type === 'researchBonusChoice') {
    title = 'Research Bonus';
    body = (
      <div className="arnak-ph-options">
        {(state.board.rowBonus ?? []).map(
          (b, i) =>
            b && (
              <button
                key={i}
                type="button"
                className="arnak-btn primary"
                onClick={() => answer({ kind: 'bonus', index: i })}
              >
                <img src={bonusUrl(b)} alt="" width={34} height={34} /> {BONUS_EFFECT[b].text}
              </button>
            )
        )}
      </div>
    );
  } else if (
    pend.type === 'pickAssistant' ||
    pend.type === 'pickOwnAssistant' ||
    pend.type === 'rescueAssistant'
  ) {
    const own = pend.type === 'pickOwnAssistant';
    const purpose = pend.type === 'rescueAssistant' ? 'rescue' : pend.purpose;
    const rows = own
      ? player.assistants.map((a, i) => ({ i, id: a.id, gold: a.gold, exhausted: a.exhausted, left: 0 }))
      : pend.type === 'rescueAssistant'
      ? (state.board.rescueStack ?? []).map((id, i) => ({ i, id, gold: false, exhausted: true, left: 1 }))
      : state.board.assistantStacks.flatMap((st, i) =>
          st[0]
            ? [{ i, id: st[0], gold: purpose === 'goldEffect', exhausted: false, left: st.length }]
            : []
        );
    const verb = {
      gain: 'Recruit',
      silverEffect: 'Use',
      goldEffect: 'Use',
      swapIn: 'Take',
      upgrade: 'Upgrade',
      refresh: 'Refresh',
      swapOut: 'Exchange',
      rescue: 'Rescue',
    }[purpose];
    title = `${verb} an Assistant`;
    const chosen = rows.find((r) => r.i === sel);
    body = (
      <div className="arnak-ph-options">
        {rows.map((r) => {
          const d = assistantDef(r.id);
          const off =
            own && purpose === 'upgrade' && r.gold
              ? 'Already gold'
              : own && purpose === 'refresh' && !r.exhausted
              ? 'Already ready'
              : null;
          return (
            <button
              key={r.i}
              type="button"
              className={`arnak-ph-row${sel === r.i ? ' on' : ''}`}
              aria-pressed={sel === r.i}
              disabled={Boolean(off)}
              onClick={() => setSel(r.i)}
            >
              <img src={assistantUrl(r.id, r.gold)} alt="" draggable={false} />
              <span>
                <strong>{d.name}</strong>
                {off && <em> {off}</em>}
                <br />
                {(r.gold ? d.gold : d.silver).labels.join(' or ')}
                {!r.gold && !off && purpose !== 'silverEffect' && (
                  <small>Gold side: {d.gold.labels.join(' or ')}</small>
                )}
              </span>
            </button>
          );
        })}
      </div>
    );
    foot = (
      <>
        <button
          type="button"
          className="arnak-btn emerald"
          disabled={!chosen}
          onClick={() => chosen && answer({ kind: 'assistant', index: chosen.i })}
        >
          {chosen ? `${verb} ${assistantDef(chosen.id).name}` : `${verb} an assistant`}
        </button>
        {(own || (purpose !== 'gain' && purpose !== 'rescue')) && skip()}
      </>
    );
  } else if (pend.type === 'payTravel') {
    title = 'Pay Travel';
    body = (
      <div className="arnak-ph-inline">
        Cost:
        {pend.icons.map((ic, i) => (
          <TravelChip key={i} icon={ic} />
        ))}
      </div>
    );
    foot = (
      <>
        <button type="button" className="arnak-btn emerald" onClick={() => onPayTravel(pend.icons)}>
          Choose Payment
        </button>
        {skip()}
      </>
    );
  } else if (pend.type === 'artifactEffect') {
    const def = cardDef(pend.card.id);
    title = def.name;
    body = (
      <div className="arnak-ph-artifact">
        <img src={cardImageUrl(pend.card.id)} alt={def.name} draggable={false} />
        <p>{def.text}</p>
      </div>
    );
    foot = (
      <>
        <button
          type="button"
          className="arnak-btn emerald"
          onClick={() => answer({ kind: 'option', index: 0 })}
        >
          Use Effect Free
        </button>
        {skip('Skip Effect')}
      </>
    );
  } else {
    foot = skip('Continue');
  }

  return (
    <div className="arnak-ph-backdrop is-choice" data-pending={type}>
      <div className="arnak-ph-sheet arnak-folio" role="dialog" aria-modal="true" aria-label={title}>
        <div className="arnak-ph-sheet-head">
          <div>
            <h3>{title}</h3>
            <p>{pendingSummary(pend)}</p>
          </div>
          <button type="button" className="arnak-ph-peek" onClick={() => setPeek(true)}>
            <Eye size={16} /> Peek Board
          </button>
        </div>
        <div className="arnak-ph-sheet-main">
          <div className="arnak-ph-sheet-body">{body}</div>
        </div>
        {foot && <div className="arnak-ph-sheet-foot">{foot}</div>}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Pinch / drag site map

const PhoneSiteMap: React.FC<{
  state: ArnakState;
  targets: BoardTargets;
  handlers: BoardHandlers;
  freshSite: number | null;
  setupClassName: string;
  /** Sites to glide to while the player is resolving a choice on the map. */
  focusSites: number[] | null;
}> = ({ focusSites, ...board }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<PanZoomHandle>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [focusRect, setFocusRect] = useState<PanZoomRect | null>(null);

  // The island is laid out to exactly fill the space, so the opening view shows every site.
  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: Math.max(el.clientHeight, 250) });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const focusKey = focusSites?.join() ?? '';
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !size) return;
    const boxes = focusKey
      ? focusKey.split(',').flatMap((i) => {
          const el = host.querySelector<HTMLElement>(`[data-site='${i}']`);
          const tier = el?.offsetParent as HTMLElement | null;
          if (!el || !tier) return [];
          return [
            {
              x: el.offsetLeft + tier.offsetLeft,
              y: el.offsetTop + tier.offsetTop,
              r: el.offsetLeft + tier.offsetLeft + el.offsetWidth,
              b: el.offsetTop + tier.offsetTop + el.offsetHeight,
            },
          ];
        })
      : [];
    if (!boxes.length) {
      setFocusRect(null);
      mapRef.current?.reset();
      return;
    }
    const pad = 18;
    const x = Math.min(...boxes.map((b) => b.x)) - pad;
    const y = Math.min(...boxes.map((b) => b.y)) - pad;
    setFocusRect({
      x,
      y,
      width: Math.max(...boxes.map((b) => b.r)) + pad - x,
      height: Math.max(...boxes.map((b) => b.b)) + pad - y,
    });
  }, [focusKey, size]);

  return (
    <div className="arnak-ph-map" ref={hostRef}>
      {size && (
        <PanZoomStage
          key={`${size.w}x${size.h}`}
          ref={mapRef}
          className="arnak-ph-map-stage"
          contentWidth={size.w}
          contentHeight={size.h}
          focusRect={focusRect}
          maxScale={1.7}
        >
          <ArnakBoard {...board} />
        </PanZoomStage>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- Camp (own board and opponents' public board)

const CampView: React.FC<{
  state: ArnakState;
  player: PlayerState;
  idx: number;
  /** Absent when looking at an opponent. */
  act?: { interactive: boolean; run: (a: ArnakAction) => void };
  onInspectCard: (id: string) => void;
}> = ({ state, player, idx, act, onInspectCard }) => {
  const sc = scorePlayer(player, state);
  const interactive = Boolean(act?.interactive);
  const slot = player.idolSlots.findIndex((u) => !u);
  const canIdol = interactive && !state.pending && player.idols > 0 && slot >= 0;
  return (
    <div className="arnak-ph-camp">
      <div className="arnak-ph-facts">
        <span>
          <b>{sc.total}</b> VP
        </span>
        <span>
          <b>{player.hand.length}</b> in hand
        </span>
        <span>
          <b>{player.deck.length}</b> in deck
        </span>
        <span>
          <b>{availableArchaeologists(state, idx)}</b> of 2 archaeologists
        </span>
        <span>
          <b>{player.idols}</b> {player.idols === 1 ? 'idol' : 'idols'} in crates
        </span>
        {player.fearTiles > 0 && (
          <span>
            <b>{plural(player.fearTiles, 'fear tile')}</b> (−2 VP each)
          </span>
        )}
        {player.templeTiles.length > 0 && (
          <span>
            Temple tiles: <b>{player.templeTiles.join(', ')}</b>
          </span>
        )}
      </div>

      <section>
        <div className="arnak-field-label">Assistants</div>
        {player.assistants.length === 0 && (
          <p className="arnak-ph-muted">None yet. The 📓 notebook recruits them on the research track.</p>
        )}
        {player.assistants.map((a, i) => {
          const d = assistantDef(a.id);
          const side = a.gold ? d.gold : d.silver;
          return (
            <div key={i} className={`arnak-ph-item${a.exhausted ? ' spent' : ''}`}>
              <img src={assistantUrl(a.id, a.gold)} alt="" draggable={false} />
              <div>
                <strong>{d.name}</strong> {a.gold ? '(gold)' : '(silver)'}
                {a.exhausted && <em> Used this round</em>}
                {!side.free && <em> Main action</em>}
                {act ? (
                  <div className="arnak-ph-itembtns">
                    {side.labels.map((l, o) => (
                      <button
                        key={o}
                        type="button"
                        className="arnak-btn primary"
                        disabled={
                          !interactive ||
                          a.exhausted ||
                          (!side.free && state.turn.mainDone) ||
                          (Boolean(state.pending) &&
                            !(side.free && side.options[o].every((e) => e.k === 'travel')))
                        }
                        onClick={() => act.run({ t: 'assistant', index: i, option: o })}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p>{side.labels.join(' or ')}</p>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {player.guardians.length > 0 && (
        <section>
          <div className="arnak-field-label">Guardians overcome (5 VP each)</div>
          {player.guardians.map((g, i) => {
            const d = guardianDef(g.id);
            return (
              <div key={i} className={`arnak-ph-item${g.boonUsed ? ' spent' : ''}`}>
                <img src={guardianUrl(g.id)} alt="" draggable={false} />
                <div>
                  <strong>{d.name}</strong>
                  {g.boonUsed && <em> Boon used</em>}
                  {act ? (
                    <div className="arnak-ph-itembtns">
                      <button
                        type="button"
                        className="arnak-btn primary"
                        disabled={!interactive || g.boonUsed || (Boolean(state.pending) && !d.boonTravel)}
                        onClick={() => act.run({ t: 'boon', index: i })}
                      >
                        Boon: {d.boonText}
                      </button>
                    </div>
                  ) : (
                    <p>Boon: {d.boonText}</p>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section>
        <div className="arnak-field-label">Idol slots</div>
        <div className="arnak-ph-slots">
          {player.idolSlots.map((used, i) => (
            <div key={i} className={used ? 'filled' : ''}>
              {used ? <img src={IDOL_BACK_URL} alt="Idol placed" /> : `${IDOL_SLOT_POINTS[i]} VP`}
            </div>
          ))}
        </div>
        {act && (
          <>
            <p className="arnak-ph-muted">
              {player.idols > 0 && slot >= 0
                ? `Free action: place an idol in slot ${slot + 1}. You lose its ${IDOL_SLOT_POINTS[slot]} empty-slot VP and gain one of these:`
                : 'Place an idol here for a bonus. Empty slots score the VP shown. Discover sites to find idols.'}
            </p>
            {player.idols > 0 && slot >= 0 && (
              <div className="arnak-ph-itembtns">
                {IDOL_SLOT_OPTIONS.map((o, i) => (
                  <button
                    key={i}
                    type="button"
                    className="arnak-btn primary"
                    disabled={!canIdol}
                    onClick={() => act.run({ t: 'idol', option: i })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section>
        <div className="arnak-field-label">Played this round ({player.play.length})</div>
        <div className="arnak-ph-thumbs">
          {player.play.map((c) => (
            <button key={c.uid} type="button" aria-label={cardDef(c.id).name} onClick={() => onInspectCard(c.id)}>
              <img src={cardImageUrl(c.id, player.color)} alt="" draggable={false} />
            </button>
          ))}
          {player.play.length === 0 && <p className="arnak-ph-muted">No cards played yet.</p>}
        </div>
      </section>
    </div>
  );
};

// ---------------------------------------------------------------- The phone table

type PhoneTab = 'map' | 'market' | 'research' | 'camp';

type Sheet =
  | { k: 'site'; site: number }
  | { k: 'hand'; uid: string }
  | { k: 'buy'; slot: number | 'top' }
  | { k: 'card'; id: string }
  | { k: 'research'; dest: ResearchSpaceId }
  | { k: 'temple'; stack: number }
  | { k: 'rivals'; idx: number }
  | { k: 'pass' }
  | null;

export interface ArnakPhoneTableProps {
  /** The table is on a TV: this phone shows the hand and camp, and the board opens when a move needs it. */
  handheld?: boolean;
  state: ArnakState;
  meIdx: number;
  canAct: boolean;
  canSeeHand: boolean;
  targets: BoardTargets;
  freshSite: number | null;
  relocateFrom: { site: number; space: number } | null;
  moveGuardFrom: number | null;
  /** These run the same code as the desktop board clicks (including the travel payment window). */
  board: BoardHandlers;
  dispatch: (a: ArnakAction) => void;
  answer: (v: AnswerValue) => void;
  onStepBack: () => void;
  onPayTravel: (icons: TravelIcon[]) => void;
  /** A window drawn by the app (payment, journal...) is open on top. */
  covered: boolean;
  menu: React.ReactNode;
  logOpen: boolean;
  onToggleLog: () => void;
  onInspectPiles: () => void;
  inspectCardId: string | null;
  onInspectCard: (id: string | null) => void;
  onShowScores: () => void;
  waveClass: (wave: string, motion?: 'slide' | 'deal' | 'drop') => string;
}

export const ArnakPhoneTable: React.FC<ArnakPhoneTableProps> = (props) => {
  const { handheld, state, meIdx, canAct, canSeeHand, targets, board, dispatch, answer, waveClass } = props;
  const [tab, setTab] = useState<PhoneTab>(handheld ? 'camp' : 'map');
  const [sheet, setSheet] = useState<Sheet>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const me = state.players[meIdx];
  const active = state.players[state.turn.player];
  const pend = canAct ? state.pending : null;
  const pendTab = pend ? PENDING_TAB[pend.type] ?? null : null;
  const waiting = state.rivalTurn ? 'Waiting for the Rival' : `Waiting for ${active.name}`;
  const price = (id: string): ResBag =>
    pend?.type === 'buy' && (pend.kind === 'either' || pend.kind === cardDef(id).kind)
      ? pend.free
        ? {}
        : cardPrice(id, pend.discount)
      : cardPrice(id, 0);

  // A new decision or turn makes an open action sheet stale; reading an opponent's camp is not affected.
  useEffect(() => {
    setSheet((s) => (s?.k === 'rivals' || s?.k === 'card' ? s : null));
  }, [state.pending?.type, state.turn.player, state.round, canAct]);

  // With a TV, the board opens for a choice that needs it and closes again once the move is made.
  const wasActing = useRef(false);
  useEffect(() => {
    if (!handheld) return;
    if (pendTab) setTab(pendTab);
    else if (wasActing.current) setTab('camp');
    wasActing.current = canAct;
  }, [handheld, canAct, pend?.type, pendTab, state.turn.mainDone]);

  // The track climbs from the bottom: open it at the player's own tokens (or what they can reach).
  useEffect(() => {
    if (panelRef.current) panelRef.current.scrollTop = 0;
    if (tab !== 'research') return;
    const el = panelRef.current?.querySelector<HTMLElement>(
      `.arnak-track-cell.target, [data-space='${me.book}'], .start-row`
    );
    const last = [...(panelRef.current?.querySelectorAll<HTMLElement>('.arnak-track-cell.target') ?? [])].pop();
    (last ?? el)?.scrollIntoView({ block: 'center' });
    // Only when the player opens the tab: later moves must not scroll it under their finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const run = (fn: () => void) => () => {
    setSheet(null);
    fn();
  };

  // ------------------------------------------------ sites
  interface SiteAction {
    label: React.ReactNode;
    run: () => void;
    /** Opens the travel payment window, which is itself the confirmation. */
    pays?: boolean;
    tone?: string;
  }
  const siteActions = (i: number): SiteAction[] => {
    if (!canAct) return [];
    const site = state.board.sites[i];
    const g = site.guardian ? guardianDef(site.guardian) : null;
    const spaces = (targets.spaces ?? []).filter((s) => s.site === i).map((s) => s.space);
    const out: SiteAction[] = [];
    if ((targets.sites ?? []).includes(i)) {
      if (pend?.type === 'moveGuardian') {
        out.push({ label: 'Move the guardian here', run: () => board.onSite?.(i) });
      } else {
        const extra = pend?.type === 'activate' && site.level === 2 && pend.l2Surcharge;
        out.push({
          label: <>Activate this site {extra && <Cost bag={extra} />}</>,
          run: () => board.onSite?.(i),
        });
      }
    }
    if ((targets.guardians ?? []).includes(i) && g) {
      out.push(
        pend?.type === 'moveGuardian'
          ? { label: `Move ${g.name}`, run: () => board.onGuardian?.(i) }
          : pend?.type === 'overcome'
          ? { label: `Overcome ${g.name} free`, run: () => board.onGuardian?.(i), tone: 'emerald' }
          : {
              label: (
                <>
                  Overcome {g.name} <Cost bag={g.cost} />
                  {glyphs(g.travel)}
                  {g.useUp ? ' + card' : ''}
                </>
              ),
              run: () => board.onGuardian?.(i),
              pays: g.travel.length > 0 || Boolean(g.useUp),
              tone: 'emerald',
            }
      );
    }
    (targets.archaeologists ?? [])
      .filter((a) => a.site === i)
      .forEach((a) =>
        out.push({ label: 'Pick up this archaeologist', run: () => board.onArch?.(i, a.space) })
      );
    spaces.forEach((sp) => {
      const cost = boardSide(state).sites[i].spaces[sp];
      const free = pend?.type === 'freeDigL0' || pend?.type === 'relocate';
      out.push({
        label: free
          ? `Send archaeologist here${spaces.length > 1 ? ` (space ${sp + 1})` : ''}`
          : `Dig here for ${glyphs(cost)}`,
        run: () => board.onSpace?.(i, sp),
        pays: !free,
      });
    });
    if ((targets.discover ?? []).includes(i)) {
      out.push({ label: 'Discover this site', run: () => board.onDiscover?.(i), pays: true });
    }
    return out;
  };

  const siteLock = (i: number): string => {
    const site = state.board.sites[i];
    if (state.gameOver) return 'The expedition is over.';
    if (!canAct) return `${waiting}.`;
    if (pend) return pendTab === 'map' ? 'This effect cannot use this site.' : 'Finish your current choice first.';
    if (state.turn.mainDone) return 'You already took your main action this turn.';
    if (site.guardian && playerOnSite(site, meIdx)) {
      const g = guardianDef(site.guardian);
      const need = missing(me, g.cost);
      return Object.keys(need).length
        ? `To overcome ${g.name} you still need ${describeBag(need)}.`
        : `To overcome ${g.name} you still need ${[g.travel.length ? `${glyphs(g.travel)} travel` : '', g.useUp ? 'a card to use up' : ''].filter(Boolean).join(' and ')}.`;
    }
    if (availableArchaeologists(state, meIdx) <= 0) return 'Both of your archaeologists are already on sites.';
    const travel = `You cannot pay the ${glyphs(boardSide(state).sites[i].spaces[isDiscovered(site) ? freeSpaces(site)[0] ?? 0 : 0])} travel. Cards in hand pay it, and 2 coins hire a ✈️.`;
    if (!isDiscovered(site)) {
      const need = DISCOVER_COST[site.level as 1 | 2];
      return me.res.compass < need ? `You need ${need} compasses (you have ${me.res.compass}).` : travel;
    }
    if (!freeSpaces(site).length) return 'No open space for an archaeologist here.';
    return travel;
  };

  const tapSite = (i: number) => {
    const acts = siteActions(i);
    if (acts.length === 1 && acts[0].pays) acts[0].run();
    else setSheet({ k: 'site', site: i });
  };

  const phoneBoard: BoardHandlers = {
    onTapSite: tapSite,
    onTapResearch: (dest) => setSheet({ k: 'research', dest }),
    onTapTemple: (stack) => setSheet({ k: 'temple', stack }),
    onInspectMarket: (slot) => setSheet({ k: 'buy', slot }),
    onInspectPiles: props.onInspectPiles,
  };

  // ------------------------------------------------ prompt
  const relocating = pend?.type === 'relocate' && props.relocateFrom;
  const movingGuard = pend?.type === 'moveGuardian' && props.moveGuardFrom !== null;
  const lastLog = state.log[state.log.length - 1];
  const prompt = state.gameOver
    ? 'Expedition complete'
    : !canAct
    ? waiting + '…'
    : pend
    ? pend.type === 'relocate'
      ? relocating
        ? 'Tap the site to move to.'
        : 'Tap a site to move your archaeologist from.'
      : pend.type === 'moveGuardian'
      ? movingGuard
        ? 'Tap the site the guardian moves to.'
        : 'Tap a guardian to move.'
      : pendingSummary(pend)
    : state.turn.mainDone
    ? 'Main action done. Play free actions or end your turn.'
    : 'Your turn: take 1 main action. ⚡ are free.';

  const campReady =
    canAct &&
    !pend &&
    ((me.idols > 0 && me.idolSlots.includes(false)) ||
      me.assistants.some(
        (a) => !a.exhausted && ((a.gold ? assistantDef(a.id).gold : assistantDef(a.id).silver).free || !state.turn.mainDone)
      ) ||
      me.guardians.some((g) => !g.boonUsed));
  const mapCount = new Set([
    ...(targets.spaces ?? []).map((s) => s.site),
    ...(targets.archaeologists ?? []).map((s) => s.site),
    ...(targets.discover ?? []),
    ...(targets.sites ?? []),
    ...(targets.guardians ?? []),
  ]);
  const boardTabs: { id: PhoneTab; label: string; dot: boolean }[] = [
    { id: 'map', label: 'Map', dot: mapCount.size > 0 },
    { id: 'market', label: handheld ? 'Card Row' : 'Cards', dot: (targets.rowSlots ?? []).length > 0 },
    { id: 'research', label: 'Research', dot: (targets.research ?? []).length + (targets.temple ?? []).length > 0 },
  ];
  const campTab = { id: 'camp' as const, label: handheld ? 'Hand' : 'Camp', dot: campReady };
  const tabs = handheld ? [campTab, ...boardTabs] : [...boardTabs, campTab];

  // ------------------------------------------------ sheets
  const cardArt = (id: string) => (
    <img src={cardImageUrl(id, me.color)} alt={cardDef(id).name} draggable={false} />
  );
  const cardFacts = (id: string) => {
    const d = cardDef(id);
    const tr = cardTravel(me, id);
    return (
      <>
        <p>{d.kind === 'fear' ? 'No effect when played. Spend it for 🥾 travel, or exile it.' : d.text}</p>
        <p className="arnak-ph-muted">
          {tr.length > 0 && `Pays ${glyphs(tr)} travel instead of being played. `}
          {d.points !== 0 && `${d.points > 0 ? '+' : '−'}${Math.abs(d.points)} VP at the end.`}
        </p>
      </>
    );
  };

  const renderSheet = (): React.ReactNode => {
    if (!sheet) return null;
    const close = () => setSheet(null);

    if (sheet.k === 'card') {
      const d = cardDef(sheet.id);
      return (
        <PhoneSheet title={d.name} card art={cardArt(sheet.id)} onClose={close}>
          {cardFacts(sheet.id)}
        </PhoneSheet>
      );
    }

    if (sheet.k === 'hand') {
      const inst = me.hand.find((c) => c.uid === sheet.uid);
      if (!inst) return null;
      const d = cardDef(inst.id);
      const ready = canAct && !pend;
      const err = !canAct
        ? state.gameOver
          ? null
          : `${waiting}.`
        : pend
        ? 'Finish your current choice first.'
        : canPlayCard(state, meIdx, inst.uid, false);
      const altErr = ready && d.passAlt ? canPlayCard(state, meIdx, inst.uid, true) : null;
      return (
        <PhoneSheet
          title={d.name}
          kicker={d.kind === 'fear' ? undefined : d.free ? 'Free action ⚡' : 'Main action'}
          card
          art={cardArt(inst.id)}
          onClose={close}
          lock={d.kind === 'fear' ? null : err}
          actions={
            ready &&
            d.kind !== 'fear' && (
              <>
                <button
                  type="button"
                  className="arnak-btn emerald"
                  disabled={Boolean(err)}
                  onClick={run(() => dispatch({ t: 'playCard', uid: inst.uid, alt: false }))}
                >
                  {d.exileSelf ? 'Play and Exile' : d.free ? '⚡ Play Free' : 'Play Card'}
                  {d.kind === 'artifact' && <Cost bag={{ tablet: 1 }} />}
                </button>
                {d.passAlt && (
                  <button
                    type="button"
                    className="arnak-btn primary"
                    disabled={Boolean(altErr)}
                    onClick={run(() => dispatch({ t: 'playCard', uid: inst.uid, alt: true }))}
                  >
                    Pass Round, Gain Bonus
                  </button>
                )}
              </>
            )
          }
        >
          {cardFacts(inst.id)}
        </PhoneSheet>
      );
    }

    if (sheet.k === 'buy') {
      const id =
        sheet.slot === 'top' ? (pend?.type === 'buy' ? pend.topCard : null) : state.board.cardRow[sheet.slot];
      if (!id) return null;
      const d = cardDef(id);
      const cost = price(id);
      const need = missing(me, cost);
      const art = d.kind === 'artifact';
      const lock = state.gameOver
        ? null
        : !canAct
        ? `${waiting}.`
        : pend && pend.type !== 'buy'
        ? 'Finish your current choice first.'
        : pend?.type === 'buy' && pend.kind !== 'either' && pend.kind !== d.kind
        ? `This effect only buys ${pend.kind === 'item' ? 'items' : 'artifacts'}.`
        : !pend && state.turn.mainDone
        ? 'You already took your main action this turn.'
        : Object.keys(need).length
        ? `You still need ${describeBag(need)}.`
        : null;
      const slot = sheet.slot;
      return (
        <PhoneSheet
          title={d.name}
          kicker={art ? 'Artifact: use its effect right away, free' : 'Item: goes to the bottom of your deck'}
          card
          art={cardArt(id)}
          onClose={close}
          lock={lock}
          actions={
            canAct && (
              <button
                type="button"
                className="arnak-btn emerald"
                disabled={Boolean(lock)}
                onClick={run(() =>
                  slot === 'top' ? answer({ kind: 'buy', slot: 'top' }) : board.onRowSlot?.(slot)
                )}
              >
                {Object.values(cost).some(Boolean) ? 'Buy' : 'Take'} <Cost bag={cost} />
              </button>
            )
          }
        >
          {cardFacts(id)}
        </PhoneSheet>
      );
    }

    if (sheet.k === 'site') {
      const site = state.board.sites[sheet.site];
      const acts = siteActions(sheet.site);
      const g = site.guardian ? guardianDef(site.guardian) : null;
      const found = isDiscovered(site);
      const who = site.spaces.flatMap((o) =>
        o ? [o.player < 0 ? 'The Rival' : o.player === meIdx ? 'You' : state.players[o.player].name] : []
      );
      return (
        <PhoneSheet
          title={found ? siteName(site) : `Undiscovered Level-${site.level} Site`}
          onClose={close}
          lock={acts.length ? null : siteLock(sheet.site)}
          art={
            <>
              {site.level === 0 ? (
                <Level0SiteArt index={site.index} />
              ) : site.tile ? (
                <img src={siteTileUrl(site.tile)} alt="" draggable={false} />
              ) : (
                site.idols.map((t, i) => (
                  <img key={i} className="is-idol" src={i === 0 ? idolUrl(t) : IDOL_BACK_URL} alt="" />
                ))
              )}
              {g && <img src={guardianUrl(g.id)} alt={g.name} draggable={false} />}
            </>
          }
          actions={acts.map((a, i) => (
            <button
              key={i}
              type="button"
              className={`arnak-btn ${a.tone ?? (i ? 'primary' : 'emerald')}`}
              onClick={run(a.run)}
            >
              {a.label}
            </button>
          ))}
        >
          <p>{siteRewardText(site)}</p>
          <p className="arnak-ph-muted">
            Cost: {boardSide(state).sites[site.index].spaces
              .filter((_, si) => !site.blocked[si])
              .map(glyphs)
              .join(' or ')}
            {!found && ` and ${DISCOVER_COST[site.level as 1 | 2]} compasses`}
            {who.length > 0 && `. Here now: ${who.join(', ')}`}
          </p>
          {g && (
            <p>
              <strong>{g.name}</strong> guards it (5 VP). Cost:{' '}
              {[
                Object.keys(g.cost).length ? describeBag(g.cost) : '',
                g.travel.length ? glyphs(g.travel) : '',
                g.useUp ? 'use up 1 card' : '',
              ]
                .filter(Boolean)
                .join(' + ')}
              . Boon: {g.boonText}. You gain a Fear if your archaeologist is still with it at the end of the
              round.
            </p>
          )}
        </PhoneSheet>
      );
    }

    if (sheet.k === 'research') {
      const side = boardSide(state);
      const def = researchSpace(side, sheet.dest);
      const row = side.rows[def.row];
      const bonus = state.board.researchBonus[sheet.dest];
      const opts = researchOptions(state, me, pend?.type === 'research' ? pend.token : undefined).filter(
        (o) => o.dest === sheet.dest
      );
      const busy = state.gameOver
        ? 'The expedition is over.'
        : !canAct
        ? `${waiting}.`
        : pend && pend.type !== 'research'
        ? 'Finish your current choice first.'
        : !pend && state.turn.mainDone
        ? 'You already took your main action this turn.'
        : !opts.length
        ? 'Neither of your tokens can step here now. Tokens climb one space at a time, and the notebook never passes the magnifying glass.'
        : null;
      const discounts = pend?.type === 'research' && pend.discounts.length ? pend.discounts : [{}];
      const free = pend?.type === 'research' && pend.free;
      const choices = busy
        ? []
        : opts.flatMap((o) =>
            discounts.map((d, di) => ({ o, di, cost: free ? {} : discountBag(o.cost, d) }))
          );
      const short = choices.length > 0 && choices.every(({ o, cost }) => !free && !canPayResearch(me, { ...o, cost }));
      return (
        <PhoneSheet
          title={sheet.dest === 'temple' ? 'Lost Temple' : `Research Row ${def.row}`}
          onClose={close}
          lock={
            busy ??
            (short
              ? def.idol
                ? 'You need an idol in your supply crates. Idols already in a slot do not count.'
                : `You still need ${describeBag(missing(me, choices[0].cost))}.`
              : null)
          }
          actions={choices.map(({ o, di, cost }) => (
            <button
              key={`${o.token}-${di}`}
              type="button"
              className="arnak-btn emerald"
              disabled={!free && !canPayResearch(me, { ...o, cost })}
              onClick={run(() =>
                pend
                  ? answer({ kind: 'research', token: o.token, dest: o.dest, discount: di })
                  : dispatch({ t: 'research', token: o.token, dest: o.dest })
              )}
            >
              <img src={researchTokenUrl(me.color, o.token)} alt="" width={22} height={22} />
              {o.token === 'glass' ? 'Move Glass' : 'Move Notebook'} <Cost bag={cost} idol={def.idol && !free} />
            </button>
          ))}
        >
          <p>
            Cost: <Cost bag={def.cost} idol={def.idol} />
          </p>
          {sheet.dest === 'temple' ? (
            <p>
              Magnifying glass only. The next to arrive scores{' '}
              {TEMPLE_POINTS[Math.min(state.board.templeArrivals, 3)]} VP
              {state.board.lostTempleBonus.length > 0 && ' and picks a bonus tile'}. From there you can buy temple
              tiles.
            </p>
          ) : (
            <>
              <p>
                🔍 <strong>Magnifying glass:</strong> {row.glassText} · {row.glassPoints} VP
              </p>
              <p>
                📓 <strong>Notebook:</strong> {row.bookText} · {row.bookPoints} VP
              </p>
              {bonus && (
                <p className="arnak-ph-inline">
                  <img src={bonusUrl(bonus)} alt="" width={26} height={26} /> First here also:{' '}
                  {BONUS_EFFECT[bonus].text}
                </p>
              )}
              {def.bonusRow && (state.board.rowBonus ?? []).some(Boolean) && (
                <>
                  <p>Also choose one of these bonus tiles:</p>
                  {(state.board.rowBonus ?? []).map(
                    (b, i) =>
                      b && (
                        <p key={i} className="arnak-ph-inline">
                          <img src={bonusUrl(b)} alt="" width={26} height={26} /> {BONUS_EFFECT[b].text}
                        </p>
                      )
                  )}
                </>
              )}
              {def.idol && (state.board.rescueStack ?? []).length > 0 && (
                <div className="arnak-ph-item">
                  <img src={assistantUrl(state.board.rescueStack![0], false)} alt="" draggable={false} />
                  <div>
                    <strong>{assistantDef(state.board.rescueStack![0]).name}</strong>
                    <p>
                      Top of {plural(state.board.rescueStack!.length, 'survivor')} waiting here. Your glass rescues one
                      of your choice.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </PhoneSheet>
      );
    }

    if (sheet.k === 'temple') {
      const st = TEMPLE_STACKS[sheet.stack];
      const left = state.board.templeStacks[sheet.stack];
      const discounts = pend?.type === 'research' && pend.discounts.length ? pend.discounts : [{}];
      const busy = state.gameOver
        ? 'The expedition is over.'
        : !canAct
        ? `${waiting}.`
        : left <= 0
        ? 'This stack is empty.'
        : me.glass !== 'temple'
        ? 'Your magnifying glass must reach the Lost Temple first.'
        : pend && (pend.type !== 'research' || pend.token === 'book')
        ? 'Finish your current choice first.'
        : !pend && state.turn.mainDone
        ? 'You already took your main action this turn.'
        : null;
      const costs = discounts.map((d) => discountBag(templeTileCost(sheet.stack, state), d));
      const short = !busy && costs.every((c) => !canAfford(me, c));
      return (
        <PhoneSheet
          title={`${st.points}-VP Temple Tile`}
          onClose={close}
          art={<img className="is-tile" src={templeTileUrl(st.points)} alt="" />}
          lock={busy ?? (short ? `You still need ${describeBag(missing(me, costs[0]))}.` : null)}
          actions={
            !busy &&
            costs.map((c, di) => (
              <button
                key={di}
                type="button"
                className="arnak-btn emerald"
                disabled={!canAfford(me, c)}
                onClick={run(() =>
                  pend
                    ? answer({ kind: 'temple', stack: sheet.stack, discount: di })
                    : board.onTemple?.(sheet.stack)
                )}
              >
                Take Tile <Cost bag={c} />
              </button>
            ))
          }
        >
          <p>
            Cost: <Cost bag={templeTileCost(sheet.stack, state)} />
          </p>
          <p className="arnak-ph-muted">{left} left in this stack.</p>
        </PhoneSheet>
      );
    }

    if (sheet.k === 'pass') {
      return (
        <PhoneSheet
          title={`Pass for Round ${ROMAN[state.round - 1]}?`}
          onClose={close}
          actions={
            <>
              <button type="button" className="arnak-btn primary" onClick={run(() => dispatch({ t: 'pass' }))}>
                Pass Round {ROMAN[state.round - 1]}
              </button>
              <button type="button" className="arnak-btn ghost" onClick={close}>
                Keep Playing
              </button>
            </>
          }
        >
          <p>
            You take no more turns this round. Cards left in your hand stay there, and next round you draw back up
            to 5.
          </p>
        </PhoneSheet>
      );
    }

    if (sheet.idx < 0 && state.rival) {
      const r = state.rival;
      const last = r.lastAction ? rivalTile(r.lastAction) : null;
      return (
        <PhoneSheet
          title={`Rival · ${scoreRival(state)?.total ?? 0} VP`}
          onClose={close}
          art={r.lastAction && <img src={rivalTileUrl(r.lastAction)} alt="" />}
        >
          {last && <p>Last action: {last.text}</p>}
          <p>
            Research row {researchRow(r.glass)} · {plural(r.cards.length, 'card')} ·{' '}
            {plural(r.idolsUnique.length + r.idolsDupes, 'idol')} · {plural(r.guardians.length, 'guardian')} ·{' '}
            {plural(r.stack.length, 'action tile')} left
          </p>
        </PhoneSheet>
      );
    }
    const p = state.players[sheet.idx];
    if (!p) return null;
    return (
      <PhoneSheet title={p.name} kicker={p.passed ? 'Passed this round' : undefined} onClose={close}>
        <ResStrip state={state} player={p} idx={sheet.idx} />
        <CampView
          state={state}
          player={p}
          idx={sheet.idx}
          onInspectCard={(id) => props.onInspectCard(id)}
        />
      </PhoneSheet>
    );
  };

  const focusSites = useMemo(
    () => (pend && pendTab === 'map' ? [...mapCount].sort((a, b) => a - b) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pend, pendTab, [...mapCount].sort().join()]
  );

  const opponents = state.players.map((p, i) => ({ p, i })).filter(({ i }) => i !== meIdx);

  const hand = (
    <div className={`arnak-ph-hand ${waveClass('player', 'slide')}`} aria-label="Your hand">
      {canSeeHand ? (
        me.hand.map((c) => {
          const playable = canAct && !pend && !canPlayCard(state, meIdx, c.uid, false);
          return (
            <button
              key={c.uid}
              type="button"
              className={playable ? 'playable' : ''}
              aria-label={cardDef(c.id).name}
              onClick={() => setSheet({ k: 'hand', uid: c.uid })}
            >
              <img src={cardImageUrl(c.id, me.color)} alt="" draggable={false} />
            </button>
          );
        })
      ) : (
        <p className="arnak-ph-muted">
          {me.name} has {plural(me.hand.length, 'card')} in hand.
        </p>
      )}
      {canSeeHand && me.hand.length === 0 && <p className="arnak-ph-muted">No cards left in hand.</p>}
    </div>
  );

  return (
    <>
      <header className="arnak-ph-bar">
        <button
          type="button"
          className={`arnak-ph-iconbtn${props.logOpen ? ' on' : ''}`}
          onClick={props.onToggleLog}
          aria-label="Expedition journal"
        >
          <MessageSquareText size={18} />
        </button>
        <div className="arnak-ph-round" aria-label={`Round ${state.round} of 5`}>
          {ROMAN[state.round - 1]}
          <small>/V</small>
        </div>
        <div className="arnak-ph-rivals">
          {opponents.map(({ p, i }) => (
            <button
              key={p.id}
              type="button"
              className={`arnak-ph-chip${i === state.turn.player && !state.rivalTurn && !state.gameOver ? ' active' : ''}${p.passed ? ' passed' : ''}`}
              style={{ ['--c' as string]: PLAYER_COLOR_HEX[p.color] }}
              onClick={() => setSheet({ k: 'rivals', idx: i })}
              aria-label={`${p.name}: ${scorePlayer(p, state).total} VP, ${plural(p.hand.length, 'card')} in hand${p.passed ? ', passed' : ''}`}
            >
              {opponents.length === 1 && <span className="arnak-ph-chipname">{p.name}</span>}
              <b>{scorePlayer(p, state).total}</b>
              <span className="arnak-ph-mini">
                <img src={CARD_BACK_URL} alt="" />
                {p.passed ? '✓' : p.hand.length}
              </span>
            </button>
          ))}
          {state.rival && (
            <button
              type="button"
              className={`arnak-ph-chip${state.rivalTurn ? ' active' : ''}`}
              style={{ ['--c' as string]: '#9aa3ad' }}
              onClick={() => setSheet({ k: 'rivals', idx: -1 })}
            >
              <span className="arnak-ph-chipname">Rival</span>
              <b>{scoreRival(state)?.total ?? 0}</b>
            </button>
          )}
        </div>
        {props.menu}
      </header>

      <div className={`arnak-ph-prompt${pend ? ' urgent' : ''}`}>
        <div className="arnak-ph-prompt-text" aria-live="polite">
          <strong>{prompt}</strong>
          {!pend && lastLog && <span>{lastLog.text}</span>}
        </div>
        {state.turn.pool.length > 0 && (
          <div className="arnak-ph-pool" aria-label="Travel left this turn">
            {state.turn.pool.map((ic, i) => (
              <TravelChip key={i} icon={ic} />
            ))}
          </div>
        )}
        {pend && pendTab && (
          <>
            {tab !== pendTab && (
              <button type="button" className="arnak-btn emerald" onClick={() => setTab(pendTab)}>
                Open {tabs.find((t) => t.id === pendTab)?.label}
              </button>
            )}
            {relocating || movingGuard ? (
              <button type="button" className="arnak-btn ghost" onClick={props.onStepBack}>
                Back
              </button>
            ) : (
              <button type="button" className="arnak-btn ghost" onClick={() => answer({ kind: 'skip' })}>
                Skip
              </button>
            )}
          </>
        )}
      </div>

      <nav className="arnak-ph-tabs" role="tablist" aria-label="Table areas">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`${tab === t.id ? 'on' : ''}${pendTab === t.id ? ' wanted' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'camp' && <small>{scorePlayer(me, state).total} VP</small>}
            {t.dot && <i aria-label="actions available" />}
          </button>
        ))}
      </nav>

      <main className={`arnak-ph-stage is-${tab}`} ref={panelRef}>
        {tab === 'map' && (
          <PhoneSiteMap
            state={state}
            targets={targets}
            handlers={phoneBoard}
            freshSite={props.freshSite}
            setupClassName={waveClass('board', 'slide')}
            focusSites={focusSites}
          />
        )}
        {tab === 'market' && (
          <>
            {pend?.type === 'buy' && pend.topCard && (
              <button
                type="button"
                className="arnak-ph-row arnak-ph-topcard"
                onClick={() => setSheet({ k: 'buy', slot: 'top' })}
              >
                <img src={cardImageUrl(pend.topCard)} alt="" />
                <span>
                  <strong>Top of the deck: {cardDef(pend.topCard).name}</strong>
                  <br />
                  <Cost bag={price(pend.topCard)} />
                </span>
              </button>
            )}
            <ArnakMarketRow
              state={state}
              targets={targets}
              handlers={phoneBoard}
              setupClassName={waveClass('market', 'slide')}
              priceLabel={(id) => (
                <span className="arnak-ph-price">
                  <Cost bag={price(id)} />
                  <em>{cardDef(id).points} VP</em>
                </span>
              )}
            />
          </>
        )}
        {tab === 'research' && (
          <ArnakResearchTrack state={state} targets={targets} handlers={phoneBoard} />
        )}
        {tab === 'camp' && (
          <>
            {handheld && hand}
            <CampView
              state={state}
              player={me}
              idx={meIdx}
              act={{ interactive: canAct, run: dispatch }}
              onInspectCard={(id) => props.onInspectCard(id)}
            />
            <section className="arnak-ph-camp">
              <div className="arnak-field-label">Assistants on offer</div>
              {state.board.assistantStacks.map((st, i) => {
                if (!st[0]) return null;
                const d = assistantDef(st[0]);
                return (
                  <div key={i} className="arnak-ph-item">
                    <img src={assistantUrl(st[0], false)} alt="" draggable={false} />
                    <div>
                      <strong>{d.name}</strong>
                      <p>{d.silver.labels.join(' or ')}</p>
                      <p className="arnak-ph-muted">Gold: {d.gold.labels.join(' or ')}</p>
                    </div>
                  </div>
                );
              })}
              <button type="button" className="arnak-btn ghost" onClick={props.onInspectPiles}>
                <Layers size={16} /> Decks and Exiled Cards
              </button>
            </section>
          </>
        )}
      </main>

      <div className="arnak-ph-actions">
        <ResStrip state={state} player={me} idx={meIdx} />
        {state.gameOver ? (
          <button type="button" className="arnak-btn emerald" onClick={props.onShowScores}>
            Scores
          </button>
        ) : canAct && !pend ? (
          state.turn.mainDone ? (
            <button type="button" className="arnak-btn emerald" onClick={() => dispatch({ t: 'endTurn' })}>
              End Turn
            </button>
          ) : (
            <button type="button" className="arnak-btn primary" onClick={() => setSheet({ k: 'pass' })}>
              Pass
            </button>
          )
        ) : (
          <button type="button" className="arnak-btn" disabled>
            {pend ? 'Choose' : 'Wait'}
          </button>
        )}
      </div>

      {!handheld && hand}

      {!props.covered && !props.inspectCardId && renderSheet()}
      {pend && !pendTab && !props.covered && !sheet && (
        <PhonePendingSheet
          key={`${pend.type}-${state.log.length}-${state.queue.length}`}
          state={state}
          player={me}
          onAnswer={answer}
          onPayTravel={props.onPayTravel}
        />
      )}
      {props.inspectCardId && (
        <PhoneSheet
          title={cardDef(props.inspectCardId).name}
          card
          art={cardArt(props.inspectCardId)}
          onClose={() => props.onInspectCard(null)}
        >
          {cardFacts(props.inspectCardId)}
        </PhoneSheet>
      )}
    </>
  );
};

export const ResStrip: React.FC<{ state: ArnakState; player: PlayerState; idx: number }> = ({ state, player, idx }) => (
  <div className="arnak-ph-res">
    {RES_ORDER.map((k) => (
      <span key={k} className={player.res[k] ? '' : 'zero'} aria-label={`${player.res[k]} ${k}`}>
        <img src={resourceUrl(k)} alt="" />
        {player.res[k]}
      </span>
    ))}
    <span className={player.idols ? '' : 'zero'} aria-label={plural(player.idols, 'idol')}>
      <img src={IDOL_BACK_URL} alt="" />
      {player.idols}
    </span>
    <span
      className={availableArchaeologists(state, idx) ? '' : 'zero'}
      aria-label={`${availableArchaeologists(state, idx)} archaeologists ready`}
    >
      <Meeple color={PLAYER_COLOR_HEX[player.color]} size={17} />
      {availableArchaeologists(state, idx)}
    </span>
  </div>
);
