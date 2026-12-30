import React from 'react';
import { IMPACT_ART, SUB_ART } from '../assets';
import { ATTR_META, ATTRIBUTES, attributeLevel, FACTION_META } from '../data';
import { activeActor, computeAllScores } from '../engine';
import type { PlayerState } from '../types';
import { Amount, type TableView } from './parts';

/** Everybody at the table, with what they have. A tap shows somebody's crew. */
export const Players: React.FC<{ view: TableView; viewed: number | null; onView: (seat: number) => void; className?: string }> = ({ view, viewed, onView, className = '' }) => {
  const { state, me, compact } = view;
  const scores = computeAllScores(state);
  const actor = activeActor(state);
  const doing = (p: PlayerState) => {
    if (actor === p.id) return p.id === me ? 'Your turn' : 'Playing now';
    if (p.passed && state.phase === 'activation') return 'Passed';
    return state.players.length > 1 && state.wavePlayer === p.id && state.phase !== 'game-over' ? 'Starts this round' : '';
  };
  return (
    <ul className={`eds-players ${className}`}>
      {state.players.map((p) => {
        const name = p.id === me ? 'You' : p.name;
        const status = doing(p);
        return (
          <li key={p.id}>
            <button
              type="button" className="eds-player" style={{ '--team': FACTION_META[p.faction].color } as React.CSSProperties} data-turn={actor === p.id || undefined}
              aria-pressed={viewed === p.id} aria-label={`${name}: show the crew`} onClick={() => onView(p.id)}
            >
              <img src={SUB_ART[p.faction]} alt="" data-glide-spot={`marker-${p.id}`} />
              <span className="eds-player-name"><b>{name}</b>{p.ai && <small>{p.standIn ? 'Computer plays' : 'Computer'}</small>}</span>
              {state.mode === 'competitive' && <strong>{scores[p.id].total} <small>{scores[p.id].total === 1 ? 'point' : 'points'}</small></strong>}
              <span className="eds-player-has" data-glide-spot={`supply-${p.id}`}>
                <Amount symbol="disc" label="Discs" value={p.stagingDiscs} />
                <Amount symbol="research" label="Research" value={p.research} />
                {ATTRIBUTES.map((attr) => <Amount key={attr} symbol={attr} label={`${ATTR_META[attr].name} level`} value={attributeLevel(p.attributes[attr])} />)}
                {p.cleanup != null && <span className="eds-amount" title={`Cleanup: ${p.cleanup}`}><img src={IMPACT_ART[p.faction]} alt="Cleanup" /> {p.cleanup}</span>}
              </span>
              {compact && <small>{p.specialists.length} in the crew, {p.vessels.length === 1 ? '1 submarine' : `${p.vessels.length} submarines`}, {p.journals.length === 1 ? '1 journal' : `${p.journals.length} journals`}</small>}
              {status && <em>{status}</em>}
            </button>
          </li>
        );
      })}
    </ul>
  );
};
