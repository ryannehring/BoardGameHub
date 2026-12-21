import React from 'react';
import { X } from 'lucide-react';
import { BRASS_ASSETS } from '../assets';
import { INDUSTRY_META, INDUSTRY_TILES } from '../data';
import { getIncomeBracketProgress, getLowestTileDef } from '../engine';
import type { BrassState, PlayerState } from '../types';
import { DOCK_INDUSTRY_ORDER, ROMAN } from '../viewHelpers';

interface BrassIndustriesModalProps {
  players: PlayerState[];
  matPlayer: PlayerState;
  setMatTabPlayerId: (id: string) => void;
  onClose: () => void;
}

export const BrassIndustriesModal: React.FC<BrassIndustriesModalProps> = ({
  players,
  matPlayer,
  setMatTabPlayerId,
  onClose,
}) => (
  <div
    className="bb-modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Industries Player Mat"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      className="bb-courtyard-modal"
      style={{ backgroundImage: `url(${BRASS_ASSETS.matCourtyard})` }}
    >
      <div className="bb-courtyard-head">
        <div className="bb-courtyard-title-tab">INDUSTRIES · {matPlayer.name.toUpperCase()}</div>
        <div className="bb-courtyard-tabs">
          {players.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`bb-cy-player-tab${matPlayer.id === p.id ? ' is-active' : ''}`}
              style={{ ['--p-color' as string]: p.color }}
              onClick={() => setMatTabPlayerId(p.id)}
            >
              <span className="bb-swatch" style={{ background: p.color }} />
              {p.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="bb-icon-close"
          onClick={onClose}
          aria-label="Close Industries Mat"
        >
          <X size={16} />
        </button>
      </div>

      <div className="bb-courtyard-tracks">
        {DOCK_INDUSTRY_ORDER.map((ind) => {
          const lowest = getLowestTileDef(matPlayer, ind);
          return (
            <div key={ind} className="bb-cy-track-row">
              <div className="bb-cy-track-name">{INDUSTRY_META[ind].label.toUpperCase()}</div>
              <div className="bb-cy-stack-strip">
                {INDUSTRY_TILES[ind].map((def, i) => {
                  const rem = matPlayer.mat[ind][i]?.remaining ?? 0;
                  const isNext = lowest?.id === def.id;
                  return (
                    <div
                      key={def.id}
                      className={`bb-cy-tile${rem === 0 ? ' is-empty' : ''}${isNext ? ' is-next' : ''}`}
                    >
                      <div className="bb-cy-tile-meta">
                        <span className="bb-dock-cost">{def.cost}</span>
                        <span className="bb-dock-vp">{def.vp}★</span>
                      </div>
                      <div
                        className="bb-cy-tile-square"
                        style={{ background: rem > 0 ? matPlayer.color : '#221e1a' }}
                      >
                        <img src={BRASS_ASSETS.industries[ind]} alt="" className="bb-cy-emblem" />
                        <span className="bb-cy-roman">{ROMAN[def.level]}</span>
                        {rem > 0 && <span className="bb-cy-qty">×{rem}</span>}
                      </div>
                      <div className="bb-cy-tile-sub">
                        +{def.incomeSteps} inc {def.cannotDevelop ? '💡' : def.canalOnly ? '· C' : def.railOnly ? '· R' : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

interface BrassIncomeTrackModalProps {
  state: BrassState;
  eraProjections: Record<string, { linkVp: number; industryVp: number; total: number }>;
  onClose: () => void;
}

export const BrassIncomeTrackModal: React.FC<BrassIncomeTrackModalProps> = ({
  state,
  eraProjections,
  onClose,
}) => (
  <div
    className="bb-modal-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Income Track and Standings"
    onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div className="bb-help-modal">
      <div className="bb-help-head">
        <div>
          <span className="bb-help-kicker">WEST MIDLANDS LEDGER</span>
          <h2>Income Track &amp; Era VP Standings</h2>
        </div>
        <button
          type="button"
          className="bb-icon-close"
          onClick={onClose}
          aria-label="Close Income Track"
        >
          <X size={16} />
        </button>
      </div>
      <div className="bb-help-body">
        <table className="bb-tile-table">
          <thead>
            <tr>
              <th>Turn Order</th>
              <th>Money</th>
              <th>Income Lv</th>
              <th>Track Space</th>
              <th>Scored VP</th>
              <th>Projected Era VP</th>
              <th>Spent</th>
              <th>Links</th>
            </tr>
          </thead>
          <tbody>
            {state.turnOrder.map((pid, idx) => {
              const p = state.players.find((pl) => pl.id === pid)!;
              const inc = getIncomeBracketProgress(p.incomeSpace);
              const est = eraProjections[p.id] ?? { linkVp: 0, industryVp: 0, total: 0 };
              return (
                <tr key={p.id}>
                  <td>
                    <strong>{idx + 1}.</strong>{' '}
                    <span className="bb-swatch" style={{ background: p.color, marginRight: 6 }} />
                    <strong>{p.name}</strong>
                  </td>
                  <td>£{p.money}</td>
                  <td><strong>{inc.level >= 0 ? `+£${inc.level}` : `-£${-inc.level}`}</strong></td>
                  <td>
                    {inc.space}/99{' '}
                    {inc.nextLevel !== null ? `(${inc.stepsToNext} to Lv ${inc.nextLevel})` : '(MAX)'}
                  </td>
                  <td><strong>{p.vp}★</strong></td>
                  <td>+{est.total} ({est.linkVp}L + {est.industryVp}I)</td>
                  <td>£{p.spentThisRound}</td>
                  <td>{p.linksRemaining}/14</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

interface BrassLogDrawerProps {
  log: BrassState['log'];
  onClose: () => void;
}

export const BrassLogDrawer: React.FC<BrassLogDrawerProps> = ({ log, onClose }) => (
  <aside
    className="bb-log-drawer"
    role="dialog"
    aria-modal="true"
    aria-label="Brass: Birmingham Game Log"
  >
    <div className="bb-help-head">
      <div>
        <span className="bb-help-kicker">INDUSTRIAL CHRONICLE</span>
        <h3>Game Log</h3>
      </div>
      <button
        type="button"
        className="bb-icon-close"
        onClick={onClose}
        aria-label="Close Game Log"
      >
        <X size={16} />
      </button>
    </div>
    <div className="bb-drawer-list">
      {log.map((entry) => (
        <div key={entry.id} className={`bb-log-item tone-${entry.tone}`}>
          <span className="bb-log-tag">
            {entry.era === 'canal' ? 'C' : 'R'}·R{entry.round}
          </span>
          <span>{entry.text}</span>
        </div>
      ))}
    </div>
  </aside>
);
