import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Flag,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { FOTF_ASSETS } from './assets';
import {
  CHARACTERS,
  DIFFICULTY_CONFIG,
  HAND_LIMIT,
  LOCATIONS,
  OBJECTIVES,
  REGIONS,
  SYMBOL_META,
  THREAT_TRACK,
} from './data';
import {
  getCharacterRemainingActions,
  getFrodoSearchDiceCount,
  getNextShadowBanner,
  getObjectiveReadiness,
  getThreatRate,
  getTotalActionsLeftThisTurn,
} from './engine';
import type { InspectTarget } from './FateHelpCard';
import type {
  CharacterId,
  FateAction,
  FateGameState,
  LocationId,
  ObjectiveId,
  PlayerCard,
  PlayerSeat,
  SymbolType,
} from './types';

const SYMBOLS: SymbolType[] = ['friendship', 'valor', 'cloak', 'ring'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export type PhoneSheet = 'quests' | 'seats' | 'shadow';

/* ------------------------------------------------------------------------- */
/* Status strip                                                              */
/* ------------------------------------------------------------------------- */
export const FatePhoneStatus: React.FC<{
  state: FateGameState;
  menu: React.ReactNode;
  onSheet: (tab: PhoneSheet) => void;
  onLog: () => void;
}> = ({ state, menu, onSheet, onLog }) => {
  const done = state.objectives.filter((o) => o.completed).length;
  const march = getNextShadowBanner(state) === 'march';
  return (
    <header className="fotf-ph-status">
      <div className="fotf-ph-status-row">
        <button
          type="button"
          className="fotf-ph-chip is-hope"
          aria-label={`Hope ${state.hope} of ${state.maxHope}, open details`}
          onClick={() => onSheet('shadow')}
        >
          <img className="fotf-tok-18" src={FOTF_ASSETS.minis.hopeStar} alt="" />
          <span>Hope</span>
          <strong>{state.hope}</strong>
        </button>
        <button
          type="button"
          className={`fotf-ph-chip ${march ? 'is-march' : 'is-hunt'}`}
          aria-label={`Threat ${getThreatRate(state)}, next shadow card ${march ? 'marches' : 'hunts'}, open details`}
          onClick={() => onSheet('shadow')}
        >
          <img className="fotf-tok-18" src={FOTF_ASSETS.minis.eye} alt="" />
          <strong>{getThreatRate(state)}</strong>
          <span>{march ? 'March' : 'Hunt'}</span>
        </button>
        <button
          type="button"
          className="fotf-ph-chip"
          aria-label={`${done} of ${state.objectives.length} quests done, open quests`}
          onClick={() => onSheet('quests')}
        >
          <Crown size={15} color="#fde047" />
          <span>Quests</span>
          <strong>
            {done}/{state.objectives.length}
          </strong>
        </button>
      </div>
      {state.players.length > 1 && (
        <div className={`fotf-ph-seats${state.players.length > 2 ? ' is-many' : ''}`}>
          {state.players.map((p) => (
            <button
              key={p.index}
              type="button"
              className={`fotf-ph-seat${p.index === state.activePlayerIndex ? ' is-active' : ''}`}
              aria-label={`${p.name}, ${plural(p.hand.length, 'card')} in hand, open Fellowship details`}
              onClick={() => onSheet('seats')}
            >
              <span className="fotf-ph-seat-name">{p.name}</span>
              <Layers size={13} />
              <strong>{p.hand.length}</strong>
            </button>
          ))}
        </div>
      )}
      <div className="fotf-ph-status-tools">
        <button type="button" className="fotf-ph-icon-btn" aria-label="Open Chronicle log" onClick={onLog}>
          <ScrollText size={18} />
        </button>
        {menu}
      </div>
    </header>
  );
};

/* ------------------------------------------------------------------------- */
/* Details sheet: quests, every seat's open hand, shadow tracks              */
/* ------------------------------------------------------------------------- */
export const FatePhoneSheet: React.FC<{
  state: FateGameState;
  tab: PhoneSheet;
  curCharId: CharacterId;
  onTab: (tab: PhoneSheet) => void;
  onClose: () => void;
  onInspect: (target: InspectTarget) => void;
  onShowLocation: (locationId: LocationId) => void;
}> = ({ state, tab, curCharId, onTab, onClose, onInspect, onShowLocation }) => {
  const march = getNextShadowBanner(state) === 'march';
  const frodoAt = state.characters['frodo-sam'].location;
  return (
    <div className="fotf-ph-sheet" role="dialog" aria-modal="true" aria-label="Game details">
      <div className="fotf-ph-sheet-head">
        <div className="fotf-ph-tabs" role="tablist">
          {(
            [
              ['quests', 'Quests'],
              ['seats', 'Fellowship'],
              ['shadow', 'Hope & Shadow'],
            ] as Array<[PhoneSheet, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`fotf-ph-tab${tab === id ? ' is-active' : ''}`}
              onClick={() => onTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="fotf-modal-close" aria-label="Close game details" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div className="fotf-ph-sheet-body">
        {tab === 'quests' &&
          state.objectives.map((prog) => {
            const def = OBJECTIVES[prog.id];
            const ready = getObjectiveReadiness(state, curCharId, prog.id);
            return (
              <div
                key={prog.id}
                className={`fotf-obj-item${prog.completed ? ' is-done' : ''}${def.isFinal ? ' is-final' : ''}${ready.canComplete ? ' is-ready' : ''}`}
              >
                <div className="fotf-obj-item-top">
                  <strong>
                    {prog.completed ? '✓ ' : def.isFinal ? '💍 ' : '★ '}
                    {def.title}
                  </strong>
                  <button type="button" className="fotf-ph-place" onClick={() => onShowLocation(def.location)}>
                    <MapPin size={13} /> {LOCATIONS[def.location].name}
                  </button>
                </div>
                <p className="fotf-small-note">{def.summary}</p>
                <div className="fotf-obj-reqs">
                  {(Object.entries(def.requiredSymbols) as Array<[SymbolType, number]>).map(([sym, n]) => (
                    <span key={sym} className="fotf-obj-sym-pill">
                      <img className="fotf-tok-18" src={FOTF_ASSETS.tokens[sym]} alt="" />
                      {n} {SYMBOL_META[sym].label}
                    </span>
                  ))}
                  {def.requiresMinFriendlyTroops && (
                    <span className="fotf-obj-cond-pill">{def.requiresMinFriendlyTroops}+ troops there</span>
                  )}
                  {def.requiresNoShadowAtLocation && <span className="fotf-obj-cond-pill">No Shadow there</span>}
                </div>
                {!prog.completed && (
                  <p className={`fotf-ph-reason${ready.canComplete ? ' is-ok' : ''}`}>
                    {CHARACTERS[curCharId].name}: {ready.canComplete ? 'ready to complete now' : ready.reason}
                  </p>
                )}
              </div>
            );
          })}

        {tab === 'seats' &&
          state.players.map((p) => (
            <section
              key={p.index}
              className={`fotf-seat-rail-item${p.index === state.activePlayerIndex ? ' is-active' : ''}`}
            >
              <div className="fotf-seat-rail-top">
                <strong>
                  {p.name}
                  {p.isAi ? ' (AI)' : ''}
                </strong>
                <span className="fotf-muted">
                  {p.hand.length}/{HAND_LIMIT} cards
                </span>
              </div>
              <div className="fotf-seat-rail-tokens">
                {SYMBOLS.map((sym) => (
                  <span key={sym} className="fotf-tok-count">
                    <img className="fotf-tok-18" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                    {p.tokens[sym]}
                  </span>
                ))}
              </div>
              <div className="fotf-ph-sheet-heroes">
                {p.characterIds.map((cid) => (
                  <div key={cid} className="fotf-ph-sheet-hero">
                    <button
                      type="button"
                      className="fotf-ph-sheet-hero-main"
                      onClick={() => onInspect({ kind: 'character', characterId: cid })}
                    >
                      <img className="fotf-avatar-36" src={FOTF_ASSETS.portraits[cid]} alt="" />
                      <strong>{CHARACTERS[cid].name}</strong>
                    </button>
                    <button
                      type="button"
                      className="fotf-ph-place"
                      onClick={() => onShowLocation(state.characters[cid].location)}
                    >
                      <MapPin size={13} /> {LOCATIONS[state.characters[cid].location].name}
                    </button>
                  </div>
                ))}
              </div>
              <div className="fotf-ph-sheet-hand">
                {p.hand.length === 0 && <span className="fotf-muted">No cards in hand</span>}
                {p.hand.map((card) => (
                  <PhoneCard key={card.uid} card={card} onClick={() => onInspect({ kind: 'card', card })} />
                ))}
              </div>
            </section>
          ))}

        {tab === 'shadow' && (
          <>
            <section className="fotf-rail-card">
              <div className="fotf-ph-kv">
                <span>Hope (game is lost at 0)</span>
                <strong>
                  {state.hope}/{state.maxHope}
                </strong>
              </div>
              <div className="fotf-hope-bar">
                <div className="fotf-hope-fill" style={{ width: `${(state.hope / state.maxHope) * 100}%` }} />
              </div>
              <div className="fotf-ph-kv">
                <span>Round</span>
                <strong>
                  {state.round} · {DIFFICULTY_CONFIG[state.difficulty].label}
                </strong>
              </div>
              <div className="fotf-ph-kv">
                <span>Player cards left (lost if empty)</span>
                <strong>{state.playerDeck.length}</strong>
              </div>
              <div className="fotf-ph-kv">
                <span>Troops in supply</span>
                <strong>
                  {state.friendlySupply} Free · {state.shadowSupply} Shadow
                </strong>
              </div>
            </section>
            <section className="fotf-rail-card">
              <div className="fotf-ph-kv">
                <span>Threat: Shadow cards each turn</span>
                <strong>{getThreatRate(state)}</strong>
              </div>
              <div className="fotf-threat-dots">
                {THREAT_TRACK.map((v, i) => (
                  <span
                    key={i}
                    className={`fotf-threat-step${i === state.threatStep ? ' is-current' : i < state.threatStep ? ' is-past' : ''}`}
                  >
                    {v}
                  </span>
                ))}
              </div>
              <p className="fotf-small-note">
                <strong>{march ? 'Next card: Crimson March.' : 'Next card: Obsidian Hunt.'}</strong>{' '}
                {march
                  ? 'Shadow troops advance along the red arrows toward Havens.'
                  : 'New Shadow troops appear and the Nazgûl may close in on Frodo.'}
              </p>
              <div className="fotf-ph-kv">
                <span>Eye of Sauron</span>
                <strong>{REGIONS[state.eyeRegion].name}</strong>
              </div>
              <div className="fotf-ph-kv">
                <span>Nazgûl</span>
                <strong>
                  {[...new Set(state.nazgulRegions)]
                    .map((r) => `${REGIONS[r].name} ×${state.nazgulRegions.filter((x) => x === r).length}`)
                    .join(', ') || 'None'}
                </strong>
              </div>
            </section>
            <section className="fotf-rail-card is-ring-card">
              <p className="fotf-small-note">
                <strong>Frodo & Sam at {LOCATIONS[frodoAt].name}.</strong> Search dice if they travel to:
              </p>
              {LOCATIONS[frodoAt].connections.map((n) => {
                const dice = getFrodoSearchDiceCount(state, n, 0);
                return (
                  <div key={n} className="fotf-ph-kv">
                    <span>{LOCATIONS[n].name}</span>
                    <strong className={dice === 0 ? 'fotf-text-safe' : 'fotf-text-danger'}>
                      {dice === 0 ? 'Safe' : plural(dice, 'die', 'dice')}
                    </strong>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------- */
/* Compact hand card: one big tap target that opens the full card            */
/* ------------------------------------------------------------------------- */
const PhoneCard: React.FC<{ card: PlayerCard; isSelected?: boolean; onClick: () => void }> = ({
  card,
  isSelected,
  onClick,
}) => (
  <button
    type="button"
    className={`fotf-ph-card${card.kind === 'event' ? ' is-event' : ''}${isSelected ? ' is-selected' : ''}`}
    style={
      card.region
        ? ({ ['--card-accent' as string]: REGIONS[card.region].color } as React.CSSProperties)
        : undefined
    }
    onClick={onClick}
  >
    <span className="fotf-ph-card-kind">{card.region ? REGIONS[card.region].name : 'Free event'}</span>
    <strong>{card.title}</strong>
    <span className="fotf-ph-card-syms">
      {card.symbols.map((sym, i) => (
        <img key={i} className="fotf-tok-18" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
      ))}
    </span>
  </button>
);

const Stepper: React.FC<{ label: string; value: number; max: number; onChange: (n: number) => void }> = ({
  label,
  value,
  max,
  onChange,
}) => (
  <div className="fotf-ph-stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>
      −
    </button>
    <strong>{value}</strong>
    <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
      +
    </button>
  </div>
);

/* ------------------------------------------------------------------------- */
/* Thumb dock: prompt, hero switcher, action grid, target picker, hand       */
/* ------------------------------------------------------------------------- */
type PanelMode = null | 'prepare' | 'muster' | 'attack' | 'capture' | 'share' | 'ability' | 'end';

export interface PhoneLocks {
  travel: string | null;
  prepare: string | null;
  muster: string | null;
  attack: string | null;
  capture: string | null;
  share: string | null;
  ability: string | null;
}

export interface FatePhoneDockProps {
  state: FateGameState;
  curCharId: CharacterId;
  /** The seat whose hand this phone shows (its own one while somebody else plays). */
  handSeat: PlayerSeat;
  canAct: boolean;
  /** Online: the choice in front of the table belongs to someone else. */
  waitingOn?: string | null;
  isAiTurn: boolean;
  locks: PhoneLocks;
  readyObjectives: ObjectiveId[];
  sharePartners: PlayerSeat[];
  maxCarryTroops: number;
  maxAttackDice: number;
  merryTagsAlong: boolean;
  /** Set while the player is choosing a place on the map. */
  targeting: { kind: 'travel' | 'ability' | 'event'; title: string; prompt: string } | null;
  targetIds: LocationId[];
  targetId: LocationId | null;
  travelTroops: number;
  travelCloaks: number;
  handOpen: boolean;
  onTravelTroops: (n: number) => void;
  onTravelCloaks: (n: number) => void;
  onPickTarget: (id: LocationId) => void;
  onConfirmTarget: () => void;
  onCancelTarget: () => void;
  onStartTravel: () => void;
  onUseAbility: () => void;
  onSelectHero: (id: CharacterId) => void;
  onToggleHand: () => void;
  onInspect: (target: InspectTarget) => void;
  onShowLocation: (id: LocationId) => void;
  onNewGame: () => void;
  dispatch: (action: FateAction) => void;
}

export const FatePhoneDock: React.FC<FatePhoneDockProps> = (p) => {
  const { state, curCharId, handSeat, locks, dispatch } = p;
  const [mode, setMode] = useState<PanelMode>(null);
  const [dice, setDice] = useState(3);
  const [shareCard, setShareCard] = useState<string | null>(null);
  const [sharePartner, setSharePartner] = useState<number | null>(null);

  useEffect(() => {
    setMode(null);
    setShareCard(null);
    setSharePartner(null);
  }, [curCharId, state.activePlayerIndex, state.phase, p.targeting?.kind]);

  const seat = state.players[state.activePlayerIndex];
  const hero = CHARACTERS[curCharId];
  const here = state.characters[curCharId].location;
  const loc = state.locations[here];
  const hereName = LOCATIONS[here].name;
  const total = getTotalActionsLeftThisTurn(state);
  const act = (action: FateAction) => {
    dispatch(action);
    setMode(null);
    setShareCard(null);
  };

  const pickedPartner = p.sharePartners.find((s) => s.index === sharePartner) ?? p.sharePartners[0];
  const diceCount = Math.max(1, Math.min(dice, p.maxAttackDice));

  /** A titled step with a Cancel and (usually) one big confirm button. */
  const step = (
    title: React.ReactNode,
    body: React.ReactNode,
    confirm: { label: React.ReactNode; onClick: () => void; disabled?: boolean; tone?: string } | null,
    onCancel: () => void = () => setMode(null)
  ) => (
    <div className="fotf-ph-panel is-step">
      <div className="fotf-ph-prompt">{title}</div>
      <div className="fotf-ph-step-body">{body}</div>
      <div className="fotf-ph-step-foot">
        <button type="button" className="fotf-ph-btn" onClick={onCancel}>
          Cancel
        </button>
        {confirm && (
          <button
            type="button"
            className={`fotf-ph-btn is-main${confirm.tone ? ` ${confirm.tone}` : ''}`}
            disabled={confirm.disabled}
            onClick={confirm.onClick}
          >
            {confirm.label}
          </button>
        )}
      </div>
    </div>
  );

  const recentLog = (
    <div className="fotf-ph-news">
      {state.log.slice(0, 3).map((e) => (
        <p key={e.id} className={`is-${e.tone}`}>
          {e.text}
        </p>
      ))}
    </div>
  );

  const renderPanel = () => {
    if (state.status !== 'playing') {
      return (
        <div className="fotf-ph-panel">
          <div className="fotf-ph-prompt">
            <strong>{state.status === 'won' ? 'Victory! The One Ring is destroyed.' : 'Defeat. Darkness falls.'}</strong>
          </div>
          <p className="fotf-ph-text">{state.endReason}</p>
          <button type="button" className="fotf-ph-btn is-main" onClick={p.onNewGame}>
            Play again
          </button>
        </div>
      );
    }

    if (!p.canAct) {
      return (
        <div className="fotf-ph-panel" aria-live="polite">
          <div className="fotf-ph-prompt">
            {p.isAiTurn && <RefreshCw size={15} className="fotf-spin" />}
            <strong>{p.isAiTurn ? `${seat.name} is taking their turn` : `Waiting for ${seat.name}`}</strong>
          </div>
          {recentLog}
        </div>
      );
    }

    if (state.pendingPrompt) {
      return (
        <div className="fotf-ph-panel">
          <div className="fotf-ph-prompt">
            <strong>{p.waitingOn ?? 'Your choice is waiting. Look around, then go back to it.'}</strong>
          </div>
          {recentLog}
        </div>
      );
    }

    if (p.targeting) {
      const t = p.targeting;
      const picked = p.targetId;
      const showDice = t.kind === 'travel' && curCharId === 'frodo-sam';
      const dangerOf = (id: LocationId) => getFrodoSearchDiceCount(state, id, p.travelCloaks);
      return step(
        <span>{t.prompt}</span>,
        <>
          <div className="fotf-ph-targets">
            {p.targetIds.map((id) => {
              const l = state.locations[id];
              const d = showDice ? dangerOf(id) : 0;
              return (
                <button
                  key={id}
                  type="button"
                  className={`fotf-ph-target${picked === id ? ' is-selected' : ''}`}
                  aria-pressed={picked === id}
                  onClick={() => p.onPickTarget(id)}
                >
                  <strong>{LOCATIONS[id].name}</strong>
                  <span>
                    {showDice ? (
                      <em className={d ? 'fotf-text-danger' : 'fotf-text-safe'}>
                        {d ? `${d} search ${d === 1 ? 'die' : 'dice'}` : 'Safe'}
                      </em>
                    ) : (
                      <>
                        {l.friendlyTroops} free · <em className="fotf-text-danger">{l.shadowTroops} shadow</em>
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          {t.kind === 'travel' && p.maxCarryTroops > 0 && (
            <Stepper label="Troops to lead" value={p.travelTroops} max={p.maxCarryTroops} onChange={p.onTravelTroops} />
          )}
          {showDice && seat.tokens.cloak > 0 && (
            <Stepper
              label="Cloaks (−1 die each)"
              value={p.travelCloaks}
              max={Math.min(4, seat.tokens.cloak)}
              onChange={p.onTravelCloaks}
            />
          )}
          {t.kind === 'travel' && p.merryTagsAlong && (
            <p className="fotf-ph-text">Merry & Pippin come along for free.</p>
          )}
        </>,
        {
          label: picked ? `${t.title} ${LOCATIONS[picked].name}` : 'Pick a place',
          disabled: !picked,
          onClick: p.onConfirmTarget,
        },
        p.onCancelTarget
      );
    }

    if (state.phase === 'draw') {
      return (
        <div className="fotf-ph-panel">
          <div className="fotf-ph-prompt">
            <strong>Draw 2 player cards</strong>
          </div>
          {recentLog}
          <button type="button" className="fotf-ph-btn is-main" onClick={() => dispatch({ type: 'DRAW_PLAYER_CARDS' })}>
            Draw 2 cards <ArrowRight size={16} />
          </button>
        </div>
      );
    }

    if (state.phase === 'shadow') {
      const last = state.lastShadowEvent;
      return (
        <div className="fotf-ph-panel">
          <div className="fotf-ph-prompt">
            <strong>
              {plural(state.shadowCardsRemainingToDraw, 'Shadow card')} to draw ·{' '}
              {getNextShadowBanner(state) === 'march' ? 'next one marches' : 'next one hunts'}
            </strong>
          </div>
          {recentLog}
          <div className="fotf-ph-step-foot">
            {last?.locationId && (
              <button type="button" className="fotf-ph-btn" onClick={() => p.onShowLocation(last.locationId!)}>
                <MapPin size={15} /> Show
              </button>
            )}
            <button
              type="button"
              className="fotf-ph-btn is-main is-danger"
              onClick={() => dispatch({ type: 'DRAW_NEXT_SHADOW_CARD' })}
            >
              Draw Shadow card <ArrowRight size={16} />
            </button>
          </div>
        </div>
      );
    }

    if (mode === 'prepare' && !locks.prepare) {
      return step(
        <span>
          <strong>Prepare at {hereName}.</strong> Take 1 token, or trade in a hand card for its symbols (+1 if it is a{' '}
          {REGIONS[LOCATIONS[here].region].name} card).
        </span>,
        <>
          <div className="fotf-ph-options">
            {SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                className="fotf-ph-option"
                onClick={() => act({ type: 'PREPARE', characterId: curCharId, chosenSymbol: sym })}
              >
                <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt="" /> {SYMBOL_META[sym].label}
              </button>
            ))}
          </div>
          {seat.hand.some((c) => c.kind === 'region') && (
            <div className="fotf-ph-hand-row">
              {seat.hand
                .filter((c) => c.kind === 'region')
                .map((c) => (
                  <PhoneCard
                    key={c.uid}
                    card={c}
                    isSelected={shareCard === c.uid}
                    onClick={() => setShareCard(shareCard === c.uid ? null : c.uid)}
                  />
                ))}
            </div>
          )}
        </>,
        {
          label: shareCard ? 'Trade in this card' : 'Pick a token or card',
          disabled: !shareCard,
          onClick: () => shareCard && act({ type: 'PREPARE', characterId: curCharId, cardUid: shareCard }),
        }
      );
    }

    if (mode === 'muster' && !locks.muster) {
      return step(
        <strong>Muster at {hereName}?</strong>,
        <p className="fotf-ph-text">
          {loc.hasHaven
            ? 'Adds 2 friendly troops at this Haven. Costs 1 action.'
            : 'No Haven here: spend 1 Valor token and 1 action to add 1 friendly troop.'}
          {curCharId === 'gimli' && loc.friendlyFaction === 'dwarf' ? ' Gimli adds 1 more.' : ''}
        </p>,
        {
          label: (
            <>
              <Shield size={16} /> Muster troops
            </>
          ),
          onClick: () => act({ type: 'MUSTER', characterId: curCharId, spendValorToken: !loc.hasHaven }),
        }
      );
    }

    if (mode === 'attack' && !locks.attack) {
      return step(
        <span>
          <strong>Attack at {hereName}:</strong> {loc.friendlyTroops} free vs {loc.shadowTroops} shadow. How many dice?
        </span>,
        <div className="fotf-ph-options">
          {Array.from({ length: p.maxAttackDice }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              className={`fotf-ph-option${diceCount === n ? ' is-selected' : ''}`}
              aria-pressed={diceCount === n}
              onClick={() => setDice(n)}
            >
              {plural(n, 'die', 'dice')}
            </button>
          ))}
        </div>,
        {
          label: (
            <>
              <Swords size={16} /> Roll {plural(diceCount, 'die', 'dice')}
            </>
          ),
          tone: 'is-danger',
          onClick: () => act({ type: 'ATTACK', characterId: curCharId, diceCount }),
        }
      );
    }

    if (mode === 'capture' && !locks.capture) {
      return step(
        <strong>Capture {hereName}?</strong>,
        <p className="fotf-ph-text">
          The Stronghold becomes a Haven and you gain 1 Hope. Costs 1 action
          {loc.friendlyTroops === 0 ? ' and 1 Valor token' : ''}.
        </p>,
        {
          label: (
            <>
              <Flag size={16} /> Capture (+1 Hope)
            </>
          ),
          onClick: () => act({ type: 'CAPTURE', characterId: curCharId }),
        }
      );
    }

    if (mode === 'share' && !locks.share && pickedPartner) {
      return step(
        <strong>Give a card to {pickedPartner.name}</strong>,
        <>
          {p.sharePartners.length > 1 && (
            <div className="fotf-ph-options">
              {p.sharePartners.map((s) => (
                <button
                  key={s.index}
                  type="button"
                  className={`fotf-ph-option${pickedPartner.index === s.index ? ' is-selected' : ''}`}
                  onClick={() => setSharePartner(s.index)}
                >
                  {s.name} ({s.hand.length})
                </button>
              ))}
            </div>
          )}
          <div className="fotf-ph-hand-row">
            {seat.hand.map((c) => (
              <PhoneCard key={c.uid} card={c} isSelected={shareCard === c.uid} onClick={() => setShareCard(c.uid)} />
            ))}
          </div>
        </>,
        {
          label: shareCard ? `Give to ${pickedPartner.name}` : 'Pick a card',
          disabled: !shareCard,
          onClick: () =>
            shareCard &&
            act({
              type: 'SHARE_CARD',
              fromPlayerIndex: seat.index,
              toPlayerIndex: pickedPartner.index,
              cardUid: shareCard,
            }),
        }
      );
    }

    if (mode === 'ability') {
      return step(
        <span>
          <strong>{hero.abilityName}</strong> · free, once per turn
        </span>,
        <>
          <p className="fotf-ph-text">{hero.abilitySummary}</p>
          {locks.ability && <p className="fotf-ph-reason">Not now: {locks.ability.toLowerCase()}.</p>}
        </>,
        {
          label: (
            <>
              <Sparkles size={16} /> Use ability
            </>
          ),
          disabled: Boolean(locks.ability),
          onClick: () => {
            setMode(null);
            p.onUseAbility();
          },
        }
      );
    }

    if (mode === 'end') {
      return step(
        <strong>End your turn now?</strong>,
        <p className="fotf-ph-text">You still have {plural(total, 'action')} you could take.</p>,
        { label: 'End turn', onClick: () => act({ type: 'END_ACTIONS' }) }
      );
    }

    const grid: Array<{
      id: Exclude<PanelMode, null> | 'travel';
      label: string;
      icon: React.ReactNode;
      note: string;
      lock: string | null;
      tone?: string;
    }> = [
      { id: 'travel', label: 'Travel', icon: <Compass size={17} />, note: '1 step', lock: locks.travel },
      { id: 'prepare', label: 'Prepare', icon: <Sparkles size={17} />, note: 'Gain tokens', lock: locks.prepare },
      {
        id: 'muster',
        label: 'Muster',
        icon: <Shield size={17} />,
        note: loc.hasHaven ? '+2 troops' : '1 Valor: +1',
        lock: locks.muster,
      },
      { id: 'attack', label: 'Attack', icon: <Swords size={17} />, note: 'Roll dice', lock: locks.attack, tone: 'is-combat' },
      { id: 'capture', label: 'Capture', icon: <Flag size={17} />, note: '+1 Hope', lock: locks.capture, tone: 'is-gold' },
      { id: 'share', label: 'Share', icon: <Users size={17} />, note: 'Give a card', lock: locks.share },
      { id: 'ability', label: 'Ability', icon: <Sparkles size={17} />, note: 'Free', lock: locks.ability, tone: 'is-ability' },
    ];

    return (
      <div className="fotf-ph-panel">
        <div className={`fotf-ph-heroes${seat.characterIds.length > 2 ? ' is-many' : ''}`}>
          {seat.characterIds.map((cid) => {
            const rem = getCharacterRemainingActions(state, cid);
            const isSel = cid === curCharId;
            return (
              <div key={cid} className={`fotf-ph-hero${isSel ? ' is-selected' : ''}${rem === 0 ? ' is-spent' : ''}`}>
                <button
                  type="button"
                  className="fotf-ph-hero-main"
                  aria-pressed={isSel}
                  onClick={() => p.onSelectHero(cid)}
                >
                  <img className="fotf-avatar-36" src={FOTF_ASSETS.portraits[cid]} alt="" />
                  <span>
                    <strong>{CHARACTERS[cid].name}</strong>
                    <em>{rem > 0 ? (seat.characterIds.length > 2 ? `${rem} left` : plural(rem, 'action')) : 'Done'}</em>
                  </span>
                </button>
                <button
                  type="button"
                  className="fotf-ph-hero-info"
                  aria-label={`About ${CHARACTERS[cid].name}`}
                  onClick={() => p.onInspect({ kind: 'character', characterId: cid })}
                >
                  <Info size={16} />
                </button>
              </div>
            );
          })}
        </div>
        {p.readyObjectives.map((id) => (
          <button
            key={id}
            type="button"
            className="fotf-ph-btn is-main fotf-ph-quest"
            onClick={() => act({ type: 'COMPLETE_OBJECTIVE', characterId: curCharId, objectiveId: id })}
          >
            <Crown size={16} /> Complete: {OBJECTIVES[id].title}
          </button>
        ))}
        <div className="fotf-ph-grid">
          {grid.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`fotf-ph-act${g.tone ? ` ${g.tone}` : ''}${g.lock ? ' is-locked' : ''}`}
              disabled={Boolean(g.lock) && g.id !== 'ability'}
              onClick={() => {
                if (g.id === 'travel') p.onStartTravel();
                else {
                  setShareCard(null);
                  setMode(g.id);
                }
              }}
            >
              <span className="fotf-ph-act-top">
                {g.icon} {g.label}
              </span>
              <small>{g.lock ?? g.note}</small>
            </button>
          ))}
          <button
            type="button"
            className={`fotf-ph-act is-end${total === 0 ? ' is-gold' : ''}`}
            onClick={() => (total === 0 ? act({ type: 'END_ACTIONS' }) : setMode('end'))}
          >
            <span className="fotf-ph-act-top">
              End <ArrowRight size={16} />
            </span>
            <small>{total === 0 ? 'Draw cards' : `${total} left`}</small>
          </button>
        </div>
      </div>
    );
  };

  // The pickers that list cards themselves replace the hand, so nothing is shown twice.
  const pickerShowsHand = p.canAct && !p.targeting && state.phase === 'actions' && (mode === 'prepare' || mode === 'share');

  return (
    <div className="fotf-ph-dock">
      {renderPanel()}
      <section className="fotf-ph-hand" aria-label={`${handSeat.name}'s hand and tokens`}>
        <div className="fotf-ph-hand-head">
          <button type="button" className="fotf-ph-hand-toggle" aria-expanded={p.handOpen} onClick={p.onToggleHand}>
            {p.handOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            Hand {handSeat.hand.length}/{HAND_LIMIT}
          </button>
          <div className="fotf-ph-tokens" aria-label="Tokens">
            {SYMBOLS.map((sym) => (
              <span key={sym}>
                <img className="fotf-tok-20" src={FOTF_ASSETS.tokens[sym]} alt={SYMBOL_META[sym].label} />
                {handSeat.tokens[sym]}
              </span>
            ))}
          </div>
        </div>
        {p.handOpen && !pickerShowsHand && (
          <div className="fotf-ph-hand-row">
            {handSeat.hand.length === 0 ? (
              <span className="fotf-muted">No cards. You draw 2 at the end of your turn.</span>
            ) : (
              handSeat.hand.map((c) => (
                <PhoneCard key={c.uid} card={c} onClick={() => p.onInspect({ kind: 'card', card: c })} />
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
