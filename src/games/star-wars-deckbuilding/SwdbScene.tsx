import React from 'react';
import { Shield, Zap } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef, otherFaction } from './data';
import { seatFaction, sideColor } from './factions';
import { attackersOf, personIn, tell, type Reader } from './tell';
import type { GameActionEvent, StarWarsDeckState } from './types';

/** Nobody misses that their own base was hit, and a base that falls is the event of the evening. */
const OWN_BASE_MS = 4000;
const BASE_FALLS_MS = 6000;

interface SwdbSceneProps {
  state: StarWarsDeckState;
  event: GameActionEvent;
  reader: Reader;
  peeking: boolean;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}

/** One attack: who did it, what it hit, and what is left of that. */
export const SwdbScene: React.FC<SwdbSceneProps> = ({ state, event, reader, peeking, onPeek, onDisable, onClose }) => {
  const by = personIn(state, event.faction, reader);
  const owner = personIn(state, otherFaction(event.faction), reader);
  const base = event.targetBaseDefId ? getBaseDef(event.targetBaseDefId) : null;
  const card = event.targetCardDefId ? getCardDef(event.targetCardDefId) : null;
  const target = base ?? card;
  const cards = event.attackerCardDefIds ?? [];
  const before = event.targetHpBefore ?? 0;
  const left = event.targetHpAfter ?? 0;
  const of = Math.max(1, event.targetMaxHp ?? before);
  const { basesToWin } = state.settings;
  const lost = event.basesLost ?? 0;
  const title = tell(event.title, state, reader);
  const detail = tell(event.detail, state, reader);
  const minimum = !base ? 0 : event.targetDestroyed ? BASE_FALLS_MS : owner.me ? OWN_BASE_MS : 0;

  return (
    <CombatCutsceneModal
      kicker={event.attackerBaseDefId ? `${by.me ? 'Your' : by.whose} base attacks` : `${by.name} ${by.me ? 'attack' : 'attacks'}`}
      title={title} subtitle={detail} accentColor={sideColor(seatFaction(state, event.faction))} className="sw-scene"
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onDisable} onClose={onClose}
      autoCloseMs={minimum > 0 ? Math.max(minimum, readingMs(`${title} ${detail} ${attackersOf(event)}`)) : undefined}
    >
      <div className="sw-clash">
        <figure>
          <div className="sw-clash-cards">
            {event.attackerBaseDefId ? <img src={baseImageUrl(event.attackerBaseDefId)} alt="" className="is-wide" />
              : cards.length > 0 ? cards.slice(0, 3).map((id, i) => <img key={i} src={cardImageUrl(id)} alt="" className={getCardDef(id).type === 'capital-ship' ? 'is-wide' : undefined} />)
              : <Zap size={44} aria-hidden="true" />}
          </div>
          <figcaption>{attackersOf(event)}</figcaption>
        </figure>
        <div className="sw-clash-hit">
          <b><strong>{event.damageDealt ?? 0}</strong> {event.targetInRow ? 'attack' : 'damage'}</b>
          {(event.shieldBlocked ?? 0) > 0 && <span><Shield size={14} aria-hidden="true" /> The shield stops {event.shieldBlocked}</span>}
        </div>
        <figure className={event.targetDestroyed ? 'is-gone' : undefined}>
          <div className="sw-clash-cards">
            {target && <img src={base ? baseImageUrl(base.id) : cardImageUrl(target.id)} alt="" className={base || card?.type === 'capital-ship' ? 'is-wide' : undefined} />}
            {event.targetDestroyed && <em>{event.targetInRow ? 'Beaten' : 'Destroyed'}</em>}
          </div>
          <figcaption>{target?.name}<small>{event.targetInRow ? 'in the galaxy row' : `${owner.whose} ${base ? 'base' : 'ship'}`}</small></figcaption>
          {!event.targetInRow && (
            <div className="sw-clash-hp" style={{ '--from': `${(before / of) * 100}%`, '--to': `${(left / of) * 100}%` } as React.CSSProperties}>
              <i /><span>{left} of {of}</span>
            </div>
          )}
        </figure>
      </div>
      {event.targetDestroyed && base && (
        <p className="sw-clash-count">
          <span aria-hidden="true">{Array.from({ length: basesToWin }, (_, i) => <i key={i} data-lost={i < lost || undefined} />)}</span>
          {lost >= basesToWin ? 'That was the last one.' : owner.me ? 'You choose a new base when your next turn begins.' : `${owner.name} chooses a new base when the next turn begins.`}
        </p>
      )}
    </CombatCutsceneModal>
  );
};
