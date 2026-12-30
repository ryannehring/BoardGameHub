import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { CASTLE_TOWER_ART, FACTION_FIG_ART } from '../assets';
import { FACTION_COLOR, num, REGION_NAME } from '../data';
import { betText, gainText, reportMs, reportTitle, who } from '../tell';
import type { BattleReport, WonderState } from '../types';

/** Who has won a battle, and what everybody gets. It stays as long as it takes to read. */
export const ReportWindow: React.FC<{
  game: WonderState;
  report: BattleReport;
  you: number | null;
  peeking: boolean;
  onPeek: () => void;
  onOff: () => void;
  onClose: () => void;
}> = ({ game: { players }, report, you, peeking, onPeek, onOff, onClose }) => {
  const { rows, bets, before, after, region, round, winner } = report;
  const ranked = [...rows].sort((a, b) => Number(a.out) - Number(b.out) || b.strength - a.strength);
  const others = players.filter(({ id }) => !rows.some(({ seat }) => seat === id) && before[id] !== after[id]);
  const change = (seat: number) => <span className="ww-change" aria-label={`From ${num(before[seat])} to ${num(after[seat])} points`}>{num(before[seat])}<ArrowRight aria-hidden="true" /><b>{num(after[seat])}</b></span>;
  return (
    <CombatCutsceneModal
      className="ww-report" kicker={`Round ${round}: ${REGION_NAME[region]}`} title={reportTitle(report, players, you)}
      subtitle="On the right are the points so far: castles count, shards cost."
      accentColor="#deb866" autoCloseMs={reportMs(report)} peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      <ol className="ww-result">
        {ranked.map((row) => {
          const { faction } = players[row.seat];
          return (
            <li key={row.seat} data-won={row.seat === winner || undefined} data-out={row.out || undefined} data-you={row.seat === you || undefined} style={{ '--fc': FACTION_COLOR[faction] } as React.CSSProperties}>
              <img src={FACTION_FIG_ART[faction]} alt="" />
              <b className="ww-strength" aria-label={row.out ? 'out' : `Strength ${row.strength}`}>{row.out ? '–' : row.strength}</b>
              <div>
                <strong>{who(players[row.seat], you).name}</strong>
                <span>{gainText(row)}{row.castle && <img src={CASTLE_TOWER_ART} alt="" />}</span>
                {row.extras.map((extra) => <small key={extra}>{extra}</small>)}
              </div>
              {change(row.seat)}
            </li>
          );
        })}
      </ol>
      {(bets.length > 0 || others.length > 0) && (
        <ul className="ww-bets">
          {bets.map((bet) => <li key={bet.seat}>{betText(bet, players, you)} {before[bet.seat] !== after[bet.seat] && change(bet.seat)}</li>)}
          {others.filter(({ id }) => !bets.some(({ seat }) => seat === id)).map((player) => <li key={player.id}>{who(player, you).name} {change(player.id)}</li>)}
        </ul>
      )}
    </CombatCutsceneModal>
  );
};
