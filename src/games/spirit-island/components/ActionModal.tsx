import React, { useEffect, useState } from 'react';
import { BookOpen, Flame, Sparkles, Wand2, X } from 'lucide-react';
import { AskFirst } from '../../../hub/tableCoach';
import { cardValue, countMovable, getPlayer, healthLeft, invaderHealth, pushCounts, strikable } from '../engine/coreOps';
import { ALL_POWERS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, type ElementType, type GameState, type InvaderUnit, type MovableTokenType } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { cardAtTable, shortLandName } from '../tableRules';
import { becauseOf, choiceLine, count, openFearCard, openPowerCard, ownerOf, plainLands, powerText } from '../tableTalk';
import { workshopMediaUrl } from '../workshopArt';
import type { CardInspection } from './CardReader';
import { CardWords } from './CardWords';
import { ElementIcon } from './ElementIcon';
import { PowerCardView } from './PowerCardView';
import { trackBenefit } from './SpiritBoardDetails';
import { SpiritPortrait } from './SpiritPortrait';
import { DialogPeekContext, TableDialog } from './TableDialog';
import './choices.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;
const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The card that the open choice belongs to, for reading it once more. */
export function choiceCard(state: GameState): CardInspection | null {
  const fear = openFearCard(state);
  if (fear) return { kind: 'fear', id: fear };
  const power = openPowerCard(state);
  return power ? { kind: 'power', id: power, choices: [power] } : null;
}

interface MapChoiceProps {
  state: GameState;
  selectedPushType: MovableTokenType;
  onSelectPushType: (t: MovableTokenType) => void;
  onSelectPresenceTrack: (track: 'energy' | 'plays') => void;
  onToggleShadowsReach: () => void;
  onCancelTarget: () => void;
  onFinishPush: () => void;
  onGatherOne: (sourceLandId: string, tokenType: MovableTokenType) => void;
  onFinishGather: () => void;
  onSkipLand: () => void;
  onInspect: (item: CardInspection) => void;
}

/** The buttons that belong to a choice on the island. The land itself is tapped on the map. */
export function MapChoice({
  state, selectedPushType, onSelectPushType, onSelectPresenceTrack, onToggleShadowsReach, onCancelTarget,
  onFinishPush, onGatherOne, onFinishGather, onSkipLand, onInspect,
}: MapChoiceProps) {
  const p = state.pending;
  if (!p || (!('validLandIds' in p) && p.type !== 'push_tokens' && p.type !== 'gather_tokens')) return null;
  if (p.type === 'target_power' && p.targetDef.targetType !== 'land') return null;
  const card = choiceCard(state);
  let choices: React.ReactNode = null;
  let done: React.ReactNode = null;

  switch (p.type) {
    case 'place_presence': {
      if (p.fromDestroyed) break;
      const player = getPlayer(state, p.playerId);
      const { energyTrack, playsTrack } = SPIRITS[player.spiritId];
      choices = ([['energy', 'Energy row', energyTrack[player.energyTrackRevealed]], ['plays', 'Card row', playsTrack[player.playsTrackRevealed]]] as const).map(([track, name, next]) => (
        <button key={track} type="button" aria-pressed={p.selectedTrack === track} disabled={!next} onClick={() => onSelectPresenceTrack(track)}>
          <span><b>{name}:</b> {next ? `then ${trackBenefit(next, track)}` : 'no piece left here'}</span>
        </button>
      ));
      break;
    }
    case 'target_power':
      choices = p.canUseShadowsReach && (
        <button type="button" aria-pressed={p.useShadowsReach} onClick={onToggleShadowsReach}>
          <Flame size={14} /> Pay 1 Energy to reach any land with Dahan
        </button>
      );
      done = <button type="button" onClick={onCancelTarget}><X size={14} /> Cancel</button>;
      break;
    case 'choose_effect_land':
      done = p.skipLabel && <button type="button" className="is-main" onClick={onSkipLand}>{p.skipLabel}</button>;
      break;
    case 'push_tokens': {
      const pieces = pushCounts(state.lands[p.sourceLandId], p);
      const active = pieces.some(({ type }) => type === selectedPushType) ? selectedPushType : pieces[0]?.type;
      choices = pieces.map(({ type, count: n }) => (
        <button key={type} type="button" aria-pressed={active === type} onClick={() => onSelectPushType(type)}>{cap(type)} ({n})</button>
      ));
      done = !p.required && <button type="button" className="is-main" onClick={onFinishPush}>{p.movedCount ? 'Done' : 'Move nothing'}</button>;
      break;
    }
    case 'gather_tokens':
      choices = state.lands[p.targetLandId].adjacentLandIds.flatMap(id => p.allowedTypes
        .map(type => ({ type, n: state.lands[id] ? countMovable(state.lands[id], type) : 0 })).filter(({ n }) => n > 0)
        .map(({ type, n }) => (
          <button key={`${id}${type}`} type="button" onClick={() => onGatherOne(id, type)}>{cap(type)} from {shortLandName(id)} ({n})</button>
        )));
      done = !p.required && <button type="button" className="is-main" onClick={onFinishGather}>{p.movedCount ? 'Done' : 'Move nothing'}</button>;
  }

  return <div className="si-map-choice">
    {choices}
    {card && <button type="button" onClick={() => onInspect(card)}><BookOpen size={14} /> Read the card</button>}
    {done}
  </div>;
}

interface PendingActionModalProps {
  state: GameState;
  shared: boolean;
  onChoosePowerDeck: (deck: 'minor' | 'major') => void;
  onDraftPowerCard: (cardId: string) => void;
  onForgetPowerCard: (cardId: string) => void;
  onSelectReclaimOne: (cardId: string) => void;
  onConfirmSpiritTarget: (targetPlayerId: string) => void;
  onCancelTarget: () => void;
  onChooseOption: (optionId: string) => void;
  onToggleElement: (el: ElementType) => void;
  onConfirmElements: () => void;
  /** Puts off setting an "any Element" space. */
  onCancelElements: () => void;
  onAssignDamage: (unitId: string, amount?: number) => void;
  onAutoDamage: () => void;
  onChooseRepeatCard: (cardId: string) => void;
  onSkipRepeat: () => void;
  onZoomCard: (cardId: string, choices: string[]) => void;
  onInspect: (item: CardInspection) => void;
}

/** Every choice that is not made on the island. */
export function PendingActionModal({
  state, shared, onChoosePowerDeck, onDraftPowerCard, onForgetPowerCard, onSelectReclaimOne, onConfirmSpiritTarget, onCancelTarget,
  onChooseOption, onToggleElement, onConfirmElements, onCancelElements, onAssignDamage, onAutoDamage, onChooseRepeatCard, onSkipRepeat,
  onZoomCard, onInspect,
}: PendingActionModalProps) {
  const p = state.pending;
  // Picked, but not yet said for sure.
  const [marked, setMarked] = useState<string | null>(null);
  const [sparing, setSparing] = useState(false);
  const [wasting, setWasting] = useState<InvaderUnit | null>(null);
  const { playerId, title: about, description, reason, remainingRepeats, remainingDamage } = (p ?? {}) as Partial<Record<string, unknown>>;
  // Every question gets a window of its own, so that the second half of a double tap cannot answer the next one.
  const question = [p?.type, playerId, about, description, reason, remainingRepeats, p?.type === 'gain_power_draft' && p.options].join();
  useEffect(() => { setMarked(null); setSparing(false); setWasting(null); }, [question, remainingDamage]);
  if (!p) return null;
  const owner = ownerOf(state);
  const who = shared && owner ? `${owner.name}: ` : '';
  const cards = (ids: string[], actionLabel: string, onPick: (id: string) => void) => (
    <div className="si-choice-cards">
      {ids.map(id => (
        <PowerCardView key={id} card={cardAtTable(state, ALL_POWERS[id])} actionLabel={marked === id ? 'This one' : actionLabel} chosen={marked === id}
          onClick={() => onPick(id)} onZoom={() => onZoomCard(id, ids)} />
      ))}
    </div>
  );

  switch (p.type) {
    case 'gain_power_deck':
      return (
        <TableDialog key={question} label="Get a new card" maxWidth={520}>
          <h2 className="modal-title">{who}Get a new card</h2>
          <p className="modal-subtitle">From which deck?</p>
          <div className="si-deck-choices">
            <button type="button" onClick={() => onChoosePowerDeck('minor')}>
              <img alt="" src={workshopMediaUrl('48d7b7bf')} />
              <strong>Minor power</strong><span>Cheap and useful, the right one for a first game. You see four and keep one.</span>
            </button>
            <button type="button" onClick={() => onChoosePowerDeck('major')}>
              <img alt="" src={workshopMediaUrl('15d52583')} />
              <strong>Major power</strong><span>Strong and expensive. You see four, keep one, and give up one of your other cards for good.</span>
            </button>
          </div>
        </TableDialog>
      );

    case 'gain_power_draft':
      return (
        <TableDialog key={question} label="Choose your new card">
          <h2 className="modal-title">{who}Choose your new card</h2>
          <p className="modal-subtitle">It goes to your hand. Tap a card to read it.</p>
          {cards(p.options, 'Take card', onDraftPowerCard)}
        </TableDialog>
      );

    case 'forget_power': {
      const player = getPlayer(state, p.playerId);
      const mine = [...player.hand, ...player.discard, ...player.played];
      return (
        <TableDialog key={question} label="Give up one card for good">
          <h2 className="modal-title">{who}Give up one card for good</h2>
          <p className="modal-subtitle">
            {p.reason.startsWith('You gained') ? 'That is the price of a major power.' : becauseOf(p.reason)} Pick the one you can do without: you will not get it back.
          </p>
          {cards(mine, 'Pick', setMarked)}
          <div className="si-choice-sure">
            <button type="button" className="btn btn-danger" disabled={!marked || !mine.includes(marked)} onClick={() => marked && onForgetPowerCard(marked)}>
              {marked ? `Give up ${ALL_POWERS[marked].name} for good` : 'Pick a card first'}
            </button>
          </div>
        </TableDialog>
      );
    }

    case 'reclaim_one':
      return (
        <TableDialog key={question} label="Take back 1 used card">
          <h2 className="modal-title">{who}Take back 1 used card</h2>
          <p className="modal-subtitle">It goes to your hand, and you can play it again.</p>
          {cards(getPlayer(state, p.playerId).discard, 'Take back', onSelectReclaimOne)}
        </TableDialog>
      );

    case 'target_power': {
      if (p.targetDef.targetType === 'land') return null;
      const caster = getPlayer(state, p.playerId);
      const text = powerText(state, p);
      return (
        <TableDialog key={question} label={p.powerName} maxWidth={480} onDismiss={onCancelTarget}>
          <h2 className="modal-title">{who}{p.powerName}</h2>
          {text && <p className="modal-subtitle">{text}</p>}
          <p className="modal-subtitle"><strong>For which spirit?</strong></p>
          <div className="si-choice-list">
            {p.validPlayerIds.map(id => {
              const target = getPlayer(state, id);
              return (
                <button key={id} type="button" className="growth-btn si-choice-spirit" style={{ '--spirit-color': target.color } as React.CSSProperties} onClick={() => onConfirmSpiritTarget(id)}>
                  <SpiritPortrait id={target.spiritId} />
                  <span><strong>{target.name}{id === caster.id && !shared ? ' (you)' : ''}</strong><small>{SPIRITS[target.spiritId].name}</small></span>
                  <small>{target.energy} Energy, {count(target.played.length, 'card')} played</small>
                </button>
              );
            })}
          </div>
          <div className="si-choice-sure"><button type="button" className="btn btn-ghost" onClick={onCancelTarget}>Cancel</button></div>
        </TableDialog>
      );
    }

    case 'choose_option': {
      const { title, text } = choiceLine(state, p);
      const card = choiceCard(state);
      return (
        <TableDialog key={question} label={title} maxWidth={480}>
          <h2 className="modal-title">{who}{title}</h2>
          {text && <p className="modal-subtitle">{text}</p>}
          <p className="modal-subtitle"><strong>{plainLands(p.description)}</strong></p>
          <div className="si-choice-list">
            {p.options.map(option => (
              <button key={option.id} type="button" className="growth-btn" disabled={option.disabled} onClick={() => onChooseOption(option.id)}>
                <strong>{plainLands(option.label)}</strong>
                <span>{plainLands(option.detail)}</span>
              </button>
            ))}
          </div>
          <CardWords text={p.options.map(option => option.label).join(' ')} most={2} />
          {card && <div className="si-choice-sure"><button type="button" className="btn btn-ghost" onClick={() => onInspect(card)}><BookOpen size={15} /> Read the card</button></div>}
        </TableDialog>
      );
    }

    case 'choose_elements':
      return (
        <TableDialog key={question} label={p.title} maxWidth={480}>
          <h2 className="modal-title">{who}{p.title}</h2>
          <p className="modal-subtitle">
            {p.fromTrack ? 'Pick the element you need this turn. It counts until the turn ends and cannot be changed.' : `Pick ${p.count} different elements. You have picked ${p.chosen.length}.`}
          </p>
          <div className="si-choice-elements">
            {ALL_ELEMENTS.map(el => (
              <button key={el} type="button" aria-pressed={p.chosen.includes(el)} className="btn btn-ghost" onClick={() => onToggleElement(el)}>
                <ElementIcon element={el} size={18} showLabel />
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} disabled={p.chosen.length !== p.count} onClick={onConfirmElements}>
            <Sparkles size={14} /> {p.chosen.length === p.count ? 'Take it' : p.count === 1 ? 'Pick an element' : `Pick ${p.count - p.chosen.length} more`}
          </button>
          {p.fromTrack && <button type="button" className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }} onClick={onCancelElements}>Choose later</button>}
        </TableDialog>
      );

    case 'assign_damage': {
      const land = state.lands[p.landId];
      const targets = strikable(state, land);
      const canSpare = targets.length > 1 && targets.some(unit => p.remainingDamage > healthLeft(state, unit));
      return (
        <TableDialog key={question} label={p.title} maxWidth={480}>
          <h2 className="modal-title">{who}{p.title}</h2>
          <p className="modal-subtitle">You have <strong>{p.remainingDamage} damage</strong> {p.remainingDamage < p.totalDamage ? 'left ' : ''}for the Invaders in {shortLandName(p.landId)}. {sparing ? 'Who gets all of it? What it does not need is lost.' : 'Who gets it?'}</p>
          <div className="si-choice-list">
            {targets.map(unit => {
              const left = healthLeft(state, unit);
              return (
                <div key={unit.id} className="si-choice-foe">
                  <img src={TOK[unit.type]} alt="" />
                  <span><strong>{cap(unit.type)}</strong><small>{left} of {invaderHealth(state, unit)} health{unit.strife ? `, ${unit.strife} Strife` : ''}</small></span>
                  {!sparing && left > 1 && <button type="button" className="btn btn-ghost" onClick={() => onAssignDamage(unit.id, 1)}>1 damage</button>}
                  {!sparing && p.remainingDamage >= left && <button type="button" className="btn btn-danger" onClick={() => onAssignDamage(unit.id, left)}>Destroy ({left})</button>}
                  {(sparing || p.remainingDamage < left) && p.remainingDamage > 1 && (
                    <button type="button" className="btn btn-danger" onClick={() => p.remainingDamage > left ? setWasting(unit) : onAssignDamage(unit.id, p.remainingDamage)}>All {p.remainingDamage} damage</button>
                  )}
                </div>
              );
            })}
          </div>
          {!sparing && <div className="si-choice-sure">
            <button type="button" className="btn btn-primary" onClick={onAutoDamage}><Wand2 size={15} /> Do it for me: destroy as much as you can</button>
          </div>}
          {canSpare && <button type="button" className="si-choice-spare" onClick={() => setSparing(!sparing)}>{sparing ? 'Back: share the damage out' : 'I want to spare one of them'}</button>}
          <DialogPeekContext.Provider value={null}>
            {wasting && <AskFirst title={`All ${p.remainingDamage} damage on this ${cap(wasting.type)}?`} yes="Yes, all of it" theme="forest"
              onYes={() => onAssignDamage(wasting.id, p.remainingDamage)} onNo={() => setWasting(null)}>
              It needs only {healthLeft(state, wasting)}. The rest is lost, and the other Invaders get none of it.
            </AskFirst>}
          </DialogPeekContext.Provider>
        </TableDialog>
      );
    }

    case 'repeat_power': {
      const target = getPlayer(state, p.targetPlayerId);
      const eligible = target.played.filter(id => ALL_POWERS[id] && cardValue(state, target, id) <= p.maxCost);
      return (
        <TableDialog key={question} label={p.title}>
          <h2 className="modal-title">{who}{p.title}</h2>
          <p className="modal-subtitle">
            Pick a played card that works once more this turn{p.pay ? ', for its Energy' : ''}.{p.remainingRepeats > 1 ? ` You can do this ${p.remainingRepeats} times.` : ''}
          </p>
          {eligible.length ? cards(eligible, 'Use it twice', onChooseRepeatCard) : <p className="modal-subtitle">No played card is cheap enough: it must cost {p.maxCost} or less.</p>}
          <div className="si-choice-sure"><button type="button" className="btn btn-ghost" onClick={onSkipRepeat}>{eligible.length ? 'No thanks' : 'Go on'}</button></div>
        </TableDialog>
      );
    }

    default:
      return null;
  }
}
